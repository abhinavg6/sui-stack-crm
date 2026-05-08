// Sui Stack CRM — Table module.
//
// One shared `Table` object per CRM "base" (Contacts / Deals / Partners /
// Custom). The encrypted payload (schema + rows + attachment refs) lives
// off-chain on Walrus; the Table object holds:
//   - the access list (owner + members) — these are the "principals"
//     authorised to read and write
//   - the current Walrus blob id of the encrypted payload
//   - a monotonically-increasing version used for optimistic concurrency
//
// Encryption is performed client-side with Seal. Seal's key servers gate
// decryption by dry-running `seal_approve(id, table, ctx)` — we approve if
// the encryption identity is namespaced under this Table's id and the
// caller is the owner or a member.

module crm::table {
    use std::string::{Self, String};
    use std::option::{Self, Option};
    use std::vector;
    use sui::object::{Self, UID, ID};
    use sui::tx_context::{Self, TxContext};
    use sui::transfer;
    use sui::event;
    use sui::clock::{Self, Clock};

    // --- error codes ---
    const ENotOwner: u64 = 0;
    const ENotMember: u64 = 1;
    const EVersionMismatch: u64 = 2;
    const EBadIdNamespace: u64 = 3;
    const EAlreadyMember: u64 = 4;
    const ENotFound: u64 = 5;

    // --- preset bases (purely informational, not enforced) ---
    const KIND_CONTACTS: u8 = 0;
    const KIND_DEALS: u8 = 1;
    const KIND_PARTNERS: u8 = 2;
    const KIND_CUSTOM: u8 = 3;

    /// A CRM table. Shared so that any principal can submit a save tx.
    public struct Table has key {
        id: UID,
        owner: address,
        name: String,
        kind: u8,
        members: vector<address>,
        /// Walrus blob id (content-address) of the current Seal-encrypted
        /// payload. `none` immediately after `create_table`, populated on
        /// first `save`.
        data_blob_id: Option<String>,
        /// Sui object id of the Walrus `Blob` shared object backing the
        /// current payload. We track it so the owner can later extend the
        /// blob's storage epochs without an off-chain lookup.
        data_blob_object_id: Option<address>,
        version: u64,
        created_at_ms: u64,
        updated_at_ms: u64,
    }

    // --- events: clients index these to render "tables I belong to" ---

    public struct TableCreated has copy, drop {
        id: ID,
        owner: address,
        name: String,
        kind: u8,
        created_at_ms: u64,
    }

    public struct MemberAdded has copy, drop {
        table_id: ID,
        member: address,
        by: address,
        ts_ms: u64,
    }

    public struct MemberRemoved has copy, drop {
        table_id: ID,
        member: address,
        by: address,
        ts_ms: u64,
    }

    public struct TableSaved has copy, drop {
        table_id: ID,
        by: address,
        version: u64,
        blob_id: String,
        ts_ms: u64,
    }

    public struct TableDeleted has copy, drop {
        table_id: ID,
        by: address,
        ts_ms: u64,
    }

    // --- create / mutate ---

    /// Create a new CRM table. Caller becomes the owner. The encrypted
    /// payload should be uploaded to Walrus and registered with `save` in a
    /// follow-up transaction.
    public entry fun create_table(
        name: vector<u8>,
        kind: u8,
        clock: &Clock,
        ctx: &mut TxContext,
    ) {
        let now = clock::timestamp_ms(clock);
        let owner = tx_context::sender(ctx);
        let id = object::new(ctx);
        let table_id = object::uid_to_inner(&id);

        // Build the table value.
        let name_str = string::utf8(name);
        // Clone for the event (String has no `copy`).
        let name_for_event = string::utf8(*string::as_bytes(&name_str));

        let table = Table {
            id,
            owner,
            name: name_str,
            kind,
            members: vector::empty(),
            data_blob_id: option::none(),
            data_blob_object_id: option::none(),
            version: 0,
            created_at_ms: now,
            updated_at_ms: now,
        };

        event::emit(TableCreated {
            id: table_id,
            owner,
            name: name_for_event,
            kind,
            created_at_ms: now,
        });

        transfer::share_object(table);
    }

    /// Owner-only: rename the table.
    public entry fun rename(
        table: &mut Table,
        new_name: vector<u8>,
        clock: &Clock,
        ctx: &TxContext,
    ) {
        assert!(tx_context::sender(ctx) == table.owner, ENotOwner);
        table.name = string::utf8(new_name);
        table.updated_at_ms = clock::timestamp_ms(clock);
    }

    /// Owner-only: add a principal who can read+write this table.
    public entry fun add_member(
        table: &mut Table,
        member: address,
        clock: &Clock,
        ctx: &TxContext,
    ) {
        assert!(tx_context::sender(ctx) == table.owner, ENotOwner);
        assert!(!vector::contains(&table.members, &member), EAlreadyMember);
        vector::push_back(&mut table.members, member);
        event::emit(MemberAdded {
            table_id: object::uid_to_inner(&table.id),
            member,
            by: table.owner,
            ts_ms: clock::timestamp_ms(clock),
        });
    }

    /// Owner-only: revoke a principal.
    public entry fun remove_member(
        table: &mut Table,
        member: address,
        clock: &Clock,
        ctx: &TxContext,
    ) {
        assert!(tx_context::sender(ctx) == table.owner, ENotOwner);
        let (found, idx) = vector::index_of(&table.members, &member);
        assert!(found, ENotFound);
        vector::remove(&mut table.members, idx);
        event::emit(MemberRemoved {
            table_id: object::uid_to_inner(&table.id),
            member,
            by: table.owner,
            ts_ms: clock::timestamp_ms(clock),
        });
    }

    /// Owner or member: register a new encrypted payload. Caller passes
    /// both the Walrus content-address blob id and the Sui object id of the
    /// Walrus `Blob` shared object backing it. Tracking the latter on chain
    /// lets the owner later call Walrus's `extend_blob` without an off-chain
    /// lookup.
    /// `expected_version` must equal the current version, otherwise the save
    /// is rejected (optimistic concurrency — clients then re-read and merge).
    public entry fun save(
        table: &mut Table,
        new_blob_id: vector<u8>,
        new_blob_object_id: address,
        expected_version: u64,
        clock: &Clock,
        ctx: &TxContext,
    ) {
        let sender = tx_context::sender(ctx);
        assert!(
            sender == table.owner || vector::contains(&table.members, &sender),
            ENotMember,
        );
        assert!(table.version == expected_version, EVersionMismatch);

        let blob_id = string::utf8(new_blob_id);
        let blob_id_for_event = string::utf8(*string::as_bytes(&blob_id));

        table.data_blob_id = option::some(blob_id);
        table.data_blob_object_id = option::some(new_blob_object_id);
        table.version = table.version + 1;
        table.updated_at_ms = clock::timestamp_ms(clock);

        event::emit(TableSaved {
            table_id: object::uid_to_inner(&table.id),
            by: sender,
            version: table.version,
            blob_id: blob_id_for_event,
            ts_ms: table.updated_at_ms,
        });
    }

    /// Owner-only: permanently destroy this Table object. The encrypted
    /// payload on Walrus is left behind and will eventually expire when its
    /// epochs run out. Members lose access immediately.
    public entry fun delete_table(
        table: Table,
        clock: &Clock,
        ctx: &TxContext,
    ) {
        assert!(tx_context::sender(ctx) == table.owner, ENotOwner);
        let table_id = object::uid_to_inner(&table.id);
        let by = table.owner;
        let ts_ms = clock::timestamp_ms(clock);

        // Destructure to drop all owned fields, then explicitly delete the UID.
        let Table {
            id,
            owner: _,
            name: _,
            kind: _,
            members: _,
            data_blob_id: _,
            data_blob_object_id: _,
            version: _,
            created_at_ms: _,
            updated_at_ms: _,
        } = table;
        object::delete(id);

        event::emit(TableDeleted { table_id, by, ts_ms });
    }

    // --- Seal access policy ---
    //
    // Seal key servers call this in a dry-run to verify the caller may
    // decrypt the identity `id`. We require:
    //   1. `id` is namespaced under this table's object id (prevents using
    //      a Table object's ACL to authorise decryption of a different
    //      identity).
    //   2. Caller is the owner or a registered member.

    public fun seal_approve(id: vector<u8>, table: &Table, ctx: &TxContext) {
        let prefix = object::id_to_bytes(&object::uid_to_inner(&table.id));
        assert!(starts_with(&id, &prefix), EBadIdNamespace);
        let sender = tx_context::sender(ctx);
        assert!(
            sender == table.owner || vector::contains(&table.members, &sender),
            ENotMember,
        );
    }

    // --- read accessors (used in client-side queries) ---

    public fun owner(t: &Table): address { t.owner }
    public fun members(t: &Table): &vector<address> { &t.members }
    public fun version(t: &Table): u64 { t.version }
    public fun data_blob_id(t: &Table): &Option<String> { &t.data_blob_id }
    public fun name(t: &Table): &String { &t.name }
    public fun kind(t: &Table): u8 { t.kind }

    // --- helpers ---

    fun starts_with(haystack: &vector<u8>, prefix: &vector<u8>): bool {
        let plen = vector::length(prefix);
        if (vector::length(haystack) < plen) {
            return false
        };
        let mut i = 0;
        while (i < plen) {
            if (*vector::borrow(haystack, i) != *vector::borrow(prefix, i)) {
                return false
            };
            i = i + 1;
        };
        true
    }

    // Re-expose preset constants so the SDK can pin them.
    public fun kind_contacts(): u8 { KIND_CONTACTS }
    public fun kind_deals(): u8 { KIND_DEALS }
    public fun kind_partners(): u8 { KIND_PARTNERS }
    public fun kind_custom(): u8 { KIND_CUSTOM }
}
