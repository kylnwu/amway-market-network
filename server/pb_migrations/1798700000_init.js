/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  // ---------------------------------------------------------------
  // 1. ranks
  // ---------------------------------------------------------------
  const ranks = new Collection({
    id: 'rks000000000001',
    type: 'base',
    name: 'ranks',
    listRule: null,
    viewRule: null,
    createRule: null,
    updateRule: null,
    deleteRule: null,
    fields: [
      { name: 'name', type: 'text', required: true, max: 80 },
      { name: 'color', type: 'text', required: true, max: 7 },
      { name: 'sort_order', type: 'number', onlyInt: true, min: 0 },
    ],
    indexes: [
      'CREATE UNIQUE INDEX idx_ranks_name ON ranks (name)',
      'CREATE UNIQUE INDEX idx_ranks_color ON ranks (color)',
    ],
  });
  app.save(ranks);

  // ---------------------------------------------------------------
  // 2. settings
  // ---------------------------------------------------------------
  const settings = new Collection({
    id: 'set000000000001',
    type: 'base',
    name: 'settings',
    listRule: null,
    viewRule: null,
    createRule: null,
    updateRule: null,
    deleteRule: null,
    fields: [
      { name: 'key', type: 'text', required: true, max: 80 },
      { name: 'value', type: 'text', max: 2000 },
    ],
    indexes: ['CREATE UNIQUE INDEX idx_settings_key ON settings (key)'],
  });
  app.save(settings);

  // ---------------------------------------------------------------
  // 3. members (auth)
  // ---------------------------------------------------------------
  const members = new Collection({
    id: 'mbr000000000001',
    type: 'auth',
    name: 'members',
    listRule: null,
    viewRule: null,
    createRule: null,
    updateRule: null,
    deleteRule: null,
    fields: [
      { name: 'name', type: 'text', required: true, max: 40 },
      { name: 'phone', type: 'text', required: true, max: 20 },
      { name: 'gender', type: 'select', required: true, maxSelect: 1, values: ['male', 'female'] },
      { name: 'avatar', type: 'file', maxSelect: 1, maxSize: 2097152, mimeTypes: ['image/jpeg', 'image/png', 'image/webp'] },
      { name: 'wechat', type: 'text', max: 80 },
      { name: 'city', type: 'text', max: 80 },
      { name: 'joined_at', type: 'date' },
      { name: 'rank', type: 'relation', maxSelect: 1, collectionId: 'rks000000000001' },
      { name: 'birth_order', type: 'number', onlyInt: true, min: 0 },
      { name: 'order_index', type: 'number', onlyInt: true, min: 0 },
      { name: 'state', type: 'select', maxSelect: 1, values: ['normal', 'pending', 'grace', 'deleted'] },
      { name: 'is_root', type: 'bool' },
      { name: 'must_change_password', type: 'bool' },
      { name: 'token_version', type: 'number', onlyInt: true, min: 0 },
      { name: 'note', type: 'text', max: 2000 },
      { name: 'deleted_at', type: 'date' },
      { name: 'deleted_by', type: 'text', max: 120 },
    ],
    indexes: [
      'CREATE UNIQUE INDEX idx_members_phone ON members (phone)',
      'CREATE INDEX idx_members_state ON members (state)',
    ],
  });
  app.save(members);

  // Self-relations can only be added after the members collection exists.
  const membersWithRelations = app.findCollectionByNameOrId('members');
  membersWithRelations.fields.add(
    new RelationField({
      name: 'sponsor',
      maxSelect: 1,
      collectionId: membersWithRelations.id,
    }),
  );
  membersWithRelations.fields.add(
    new RelationField({
      name: 'parent',
      maxSelect: 1,
      collectionId: membersWithRelations.id,
    }),
  );
  membersWithRelations.indexes.push('CREATE UNIQUE INDEX idx_members_sponsor_birth ON members (sponsor, birth_order)');
  membersWithRelations.indexes.push('CREATE UNIQUE INDEX idx_members_parent_order ON members (parent, order_index)');
  app.save(membersWithRelations);

  // ---------------------------------------------------------------
  // 4. admins (auth)
  // ---------------------------------------------------------------
  const admins = new Collection({
    id: 'adm000000000001',
    type: 'auth',
    name: 'admins',
    listRule: null,
    viewRule: null,
    createRule: null,
    updateRule: null,
    deleteRule: null,
    fields: [
      { name: 'username', type: 'text', required: true, max: 60 },
      { name: 'role', type: 'select', maxSelect: 1, values: ['superadmin'] },
      { name: 'token_version', type: 'number', onlyInt: true, min: 0 },
    ],
    indexes: ['CREATE UNIQUE INDEX idx_admins_username ON admins (username)'],
  });
  app.save(admins);

  // ---------------------------------------------------------------
  // 5. invite_links
  // ---------------------------------------------------------------
  const inviteLinks = new Collection({
    id: 'lnk000000000001',
    type: 'base',
    name: 'invite_links',
    listRule: null,
    viewRule: null,
    createRule: null,
    updateRule: null,
    deleteRule: null,
    fields: [
      { name: 'token', type: 'text', required: true, max: 128 },
      { name: 'creator', type: 'relation', required: true, maxSelect: 1, collectionId: 'mbr000000000001' },
      { name: 'expires_at', type: 'date', required: true },
      { name: 'revoked_at', type: 'date' },
      { name: 'revoke_reason', type: 'select', maxSelect: 1, values: ['manual', 'creator_deleted', 'target_request'] },
      { name: 'use_count', type: 'number', onlyInt: true, min: 0 },
      { name: 'last_used_at', type: 'date' },
    ],
    indexes: [
      'CREATE UNIQUE INDEX idx_links_token ON invite_links (token)',
      'CREATE INDEX idx_links_creator_expires ON invite_links (creator, expires_at)',
    ],
  });
  app.save(inviteLinks);

  // members.invited_by_link relation references invite_links, which is saved
  // after members. Update members after invite_links exists.
  const membersAfter = app.findCollectionByNameOrId('members');
  membersAfter.fields.add(
    new RelationField({
      name: 'invited_by_link',
      maxSelect: 1,
      collectionId: inviteLinks.id,
    }),
  );
  app.save(membersAfter);

  // ---------------------------------------------------------------
  // 6. deletion_requests
  // ---------------------------------------------------------------
  const deletionRequests = new Collection({
    id: 'del000000000001',
    type: 'base',
    name: 'deletion_requests',
    listRule: null,
    viewRule: null,
    createRule: null,
    updateRule: null,
    deleteRule: null,
    fields: [
      { name: 'requester', type: 'relation', required: true, maxSelect: 1, collectionId: 'mbr000000000001' },
      { name: 'target', type: 'relation', required: true, maxSelect: 1, collectionId: 'mbr000000000001' },
      { name: 'status', type: 'select', maxSelect: 1, values: ['pending', 'grace', 'agreed', 'rejected', 'withdrawn', 'auto_deleted', 'admin_deleted'] },
      { name: 'requested_at', type: 'date' },
      { name: 'grace_days', type: 'number', onlyInt: true },
      { name: 'grace_started_at', type: 'date' },
      { name: 'deadline_at', type: 'date' },
      { name: 'resolved_at', type: 'date' },
      { name: 'resolved_by', type: 'text', max: 120 },
      { name: 'resolution_note', type: 'text', max: 2000 },
    ],
    indexes: [
      'CREATE INDEX idx_deletion_target_status ON deletion_requests (target, status)',
      'CREATE INDEX idx_deletion_status_deadline ON deletion_requests (status, deadline_at)',
    ],
  });
  app.save(deletionRequests);

  // ---------------------------------------------------------------
  // 7. notifications
  // ---------------------------------------------------------------
  const notifications = new Collection({
    id: 'ntf000000000001',
    type: 'base',
    name: 'notifications',
    listRule: null,
    viewRule: null,
    createRule: null,
    updateRule: null,
    deleteRule: null,
    fields: [
      { name: 'recipient_type', type: 'select', maxSelect: 1, values: ['member', 'admin'] },
      { name: 'recipient_id', type: 'text', max: 60 },
      { name: 'type', type: 'text', max: 80 },
      { name: 'title', type: 'text', max: 200 },
      { name: 'body', type: 'text', max: 2000 },
      { name: 'payload', type: 'json' },
      { name: 'read_at', type: 'date' },
    ],
    indexes: [
      'CREATE INDEX idx_notifications_recipient ON notifications (recipient_type, recipient_id, read_at)',
    ],
  });
  app.save(notifications);

  // ---------------------------------------------------------------
  // 8. audit_logs
  // ---------------------------------------------------------------
  const auditLogs = new Collection({
    id: 'aud000000000001',
    type: 'base',
    name: 'audit_logs',
    listRule: null,
    viewRule: null,
    createRule: null,
    updateRule: null,
    deleteRule: null,
    fields: [
      { name: 'actor_type', type: 'select', maxSelect: 1, values: ['member', 'admin', 'system'] },
      { name: 'actor_id', type: 'text', max: 60 },
      { name: 'action', type: 'text', max: 80 },
      { name: 'target_type', type: 'text', max: 40 },
      { name: 'target_id', type: 'text', max: 60 },
      { name: 'before', type: 'json' },
      { name: 'after', type: 'json' },
      { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
      { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
    ],
    indexes: ['CREATE INDEX idx_audit_created ON audit_logs (created)'],
  });
  app.save(auditLogs);

  // ---------------------------------------------------------------
  // 9. role_permissions (RBAC placeholder)
  // ---------------------------------------------------------------
  const rolePermissions = new Collection({
    id: 'rul000000000001',
    type: 'base',
    name: 'role_permissions',
    listRule: null,
    viewRule: null,
    createRule: null,
    updateRule: null,
    deleteRule: null,
    fields: [
      { name: 'role', type: 'text', max: 60 },
      { name: 'permission', type: 'text', max: 80 },
      { name: 'allowed', type: 'bool' },
    ],
    indexes: ['CREATE UNIQUE INDEX idx_rbac_role_perm ON role_permissions (role, permission)'],
  });
  app.save(rolePermissions);

  // ---------------------------------------------------------------
  // Seed 23 ranks
  // ---------------------------------------------------------------
  const rankSeeds = [
    ['直销员', '#2DD4BF'],
    ['经销商', '#FB923C'],
    ['菁英创客', '#A3E635'],
    ['营销助理', '#34D399'],
    ['营销主任', '#22D3EE'],
    ['高级营销主任', '#38BDF8'],
    ['创办人高级营销主任', '#60A5FA'],
    ['助理营销经理', '#818CF8'],
    ['创办人助理营销经理', '#A78BFA'],
    ['营销经理', '#C084FC'],
    ['创办人营销经理', '#E879F9'],
    ['高级营销经理', '#F472B6'],
    ['创办人高级营销经理', '#FB7185'],
    ['营销总监', '#F87171'],
    ['创办人营销总监', '#F59E0B'],
    ['高级营销总监', '#FBBF24'],
    ['创办人高级营销总监', '#EAB308'],
    ['资深营销总监', '#D97706'],
    ['创办人资深营销总监', '#B45309'],
    ['全球政策咨询委员', '#E11D48'],
    ['全球政策创办人咨询委员', '#BE123C'],
    ['全球政策资深咨询委员', '#A21CAF'],
    ['全球政策创办人资深咨询委员', '#701A75'],
  ];

  let defaultRankId = '';
  rankSeeds.forEach((seed, index) => {
    const record = new Record(ranks);
    record.set('name', seed[0]);
    record.set('color', seed[1]);
    record.set('sort_order', index);
    app.save(record);
    if (index === 0) defaultRankId = record.id;
  });

  const setting = new Record(settings);
  setting.set('key', 'default_rank_id');
  setting.set('value', defaultRankId);
  app.save(setting);

  const rootSetting = new Record(settings);
  rootSetting.set('key', 'root_member_id');
  rootSetting.set('value', '');
  app.save(rootSetting);

  const schemaSetting = new Record(settings);
  schemaSetting.set('key', 'schema_version');
  schemaSetting.set('value', '1');
  app.save(schemaSetting);
}, (app) => {
  const names = [
    'role_permissions',
    'audit_logs',
    'notifications',
    'deletion_requests',
    'invite_links',
    'admins',
    'members',
    'settings',
    'ranks',
  ];
  names.forEach((name) => {
    try {
      const collection = app.findCollectionByNameOrId(name);
      if (collection) app.delete(collection);
    } catch (e) {
      // already gone
    }
  });
});
