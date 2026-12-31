// ---------------------------------------------------------------------------
// Auth: member login
// ---------------------------------------------------------------------------

routerAdd('POST', '/api/auth/member/login', (e) => {
    const h = require(__hooks + '/lib.js');
  try {
    const body = e.requestInfo().body || {};
    const phone = String(body.phone || '').trim();
    const password = String(body.password || '');
    if (!phone || !password) return h.jsonError(e, 400, 'VALIDATION', '请输入手机号和密码');

    let record;
    try {
      record = $app.findFirstRecordByData('members', 'phone', phone);
    } catch (err) {
      return h.jsonError(e, 401, 'AUTH_INVALID', '手机号或密码不正确');
    }
    if (record.getString('state') === 'deleted') {
      return h.jsonError(e, 403, 'AUTH_DISABLED', '账号不可用');
    }
    if (!record.validatePassword(password)) {
      return h.jsonError(e, 401, 'AUTH_INVALID', '手机号或密码不正确');
    }

    const token = record.newAuthToken();
    return e.json(200, {
      ok: true,
      data: {
        token: token,
        member: h.memberPublic(record),
      },
    });
  } catch (err) {
    return h.jsonError(e, 500, 'INTERNAL', String(err));
  }
});

// ---------------------------------------------------------------------------
// Auth: admin login (admins collection OR PocketBase superuser for bootstrap)
// ---------------------------------------------------------------------------

routerAdd('POST', '/api/auth/admin/login', (e) => {
    const h = require(__hooks + '/lib.js');
  try {
    const body = e.requestInfo().body || {};
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    if (!username || !password) return h.jsonError(e, 400, 'VALIDATION', '请输入用户名和密码');

    let record = null;
    let role = 'superadmin';

    try {
      record = $app.findFirstRecordByData('admins', 'username', username);
      role = record.getString('role') || 'superadmin';
    } catch (err) {
      record = null;
    }

    if (!record) {
      try {
        record = $app.findFirstRecordByData('_superusers', 'email', username);
      } catch (err) {
        record = null;
      }
    }

    if (!record || !record.validatePassword(password)) {
      return h.jsonError(e, 401, 'AUTH_INVALID', '用户名或密码不正确');
    }

    const token = record.newAuthToken();
    return e.json(200, {
      ok: true,
      data: {
        token: token,
        admin: {
          id: record.id,
          username: username,
          role: role,
        },
      },
    });
  } catch (err) {
    return h.jsonError(e, 500, 'INTERNAL', String(err));
  }
});


// ---------------------------------------------------------------------------
// Password: change (member or admin) and admin reset
// ---------------------------------------------------------------------------

routerAdd('POST', '/api/auth/change-password', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isMemberAuth(e.auth) && !h.isAdminAuth(e.auth)) {
    return h.jsonError(e, 401, 'AUTH_INVALID', '请先登录');
  }
  const body = e.requestInfo().body || {};
  const oldPassword = String(body.old_password || '');
  const newPassword = String(body.new_password || '');
  if (!oldPassword || !newPassword) return h.jsonError(e, 400, 'VALIDATION', '请填写原密码和新密码');
  if (!h.validatePasswordStrength(newPassword)) {
    return h.jsonError(e, 400, 'VALIDATION', '新密码至少 8 位，需包含字母和数字');
  }
  if (oldPassword === newPassword) return h.jsonError(e, 400, 'VALIDATION', '新密码不能和原密码相同');

  const isMember = h.isMemberAuth(e.auth);
  let record;
  try {
    record = $app.findRecordById(isMember ? 'members' : 'admins', e.auth.id);
  } catch (err) {
    return h.jsonError(e, 404, 'NOT_FOUND', '账号不存在');
  }
  if (!record.validatePassword(oldPassword)) {
    return h.jsonError(e, 400, 'PASSWORD_WRONG', '原密码不正确');
  }
  record.setPassword(newPassword);
  if (isMember) record.set('must_change_password', false);
  record.refreshTokenKey();
  $app.save(record);
  h.writeAudit(isMember ? 'member' : 'admin', record.id, isMember ? 'member.password_change' : 'admin.password_change', isMember ? 'member' : 'admin', record.id, {}, {});
  return e.json(200, { ok: true, data: { token: record.newAuthToken() } });
}, $apis.requireAuth());

routerAdd('POST', '/api/auth/logout', (e) => {
    const h = require(__hooks + '/lib.js');
  try {
    const isMember = h.isMemberAuth(e.auth);
    const collectionName = e.auth.collection().name;
    let record;
    if (isMember) {
      record = $app.findRecordById('members', e.auth.id);
    } else if (collectionName === '_superusers') {
      record = $app.findRecordById('_superusers', e.auth.id);
    } else {
      record = $app.findRecordById('admins', e.auth.id);
    }
    // PocketBase keeps one auth token key per record, so rotating it revokes
    // every token issued for this account (all devices).
    record.refreshTokenKey();
    $app.save(record);
    h.writeAudit(isMember ? 'member' : 'admin', record.id, isMember ? 'member.logout' : 'admin.logout', isMember ? 'member' : 'admin', record.id, {}, {});
    return e.json(200, { ok: true, data: { logged_out: true } });
  } catch (err) {
    return h.jsonError(e, 500, 'INTERNAL', String(err));
  }
}, $apis.requireAuth());

routerAdd('POST', '/api/admin/members/{id}/reset-password', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isAdminAuth(e.auth)) return h.jsonError(e, 403, 'FORBIDDEN', '需要管理员权限');
  const id = e.request.pathValue('id');
  let record;
  try {
    record = $app.findRecordById('members', id);
  } catch (err) {
    return h.jsonError(e, 404, 'NOT_FOUND', '节点不存在');
  }
  if (record.getString('state') === 'deleted') {
    return h.jsonError(e, 409, 'TARGET_STATE', '已删除节点不能重置密码');
  }
  let temp = $security.randomString(8) + 'a1';
  if (!h.validatePasswordStrength(temp)) temp = $security.randomString(10) + 'A1';
  record.setPassword(temp);
  record.set('must_change_password', true);
  record.refreshTokenKey();
  $app.save(record);
  h.writeAudit('admin', e.auth.id, 'member.password_reset', 'member', record.id, {}, { must_change_password: true });
  return e.json(200, { ok: true, data: { temporary_password: temp } });
}, $apis.requireAuth());

// ---------------------------------------------------------------------------
// Register (invite link)
// ---------------------------------------------------------------------------

routerAdd('POST', '/api/register', (e) => {
    const h = require(__hooks + '/lib.js');
  try {
    const body = e.requestInfo().body || {};
    const token = String(body.token || '').trim();
    const name = String(body.nickname || body.name || '').trim();
    const phone = String(body.phone || '').trim();
    const password = String(body.password || '');
    const gender = String(body.gender || '');
    const wechat = String(body.wechat || '').trim();
    const city = String(body.city || '').trim();

    if (!token) return h.jsonError(e, 400, 'VALIDATION', '缺少注册链接');
    if (!name) return h.jsonError(e, 400, 'VALIDATION', '请填写昵称');
    if (!/^[0-9+\- ]{6,20}$/.test(phone)) return h.jsonError(e, 400, 'VALIDATION', '手机号格式不正确');
    if (!h.validatePasswordStrength(password)) return h.jsonError(e, 400, 'VALIDATION', '密码至少 8 位，需包含字母和数字');
    if (gender !== 'male' && gender !== 'female') return h.jsonError(e, 400, 'VALIDATION', '请选择性别');

    let link;
    try {
      link = $app.findFirstRecordByData('invite_links', 'token', token);
    } catch (err) {
      return h.jsonError(e, 410, 'LINK_INVALID', '链接无效或已失效');
    }
    if (!h.linkIsActive(link)) return h.jsonError(e, 410, 'LINK_INVALID', '链接已过期或已失效');
    if (!h.uniquePhone(phone)) return h.jsonError(e, 409, 'PHONE_TAKEN', '手机号已占用');

    const creatorId = link.getString('creator');
    let creator;
    try {
      creator = $app.findRecordById('members', creatorId);
    } catch (err) {
      return h.jsonError(e, 410, 'LINK_INVALID', '链接创建人不存在');
    }
    if (creator.getString('state') !== 'normal') return h.jsonError(e, 410, 'LINK_INVALID', '链接已失效');

    const member = h.createMember({
      nickname: name,
      phone: phone,
      password: password,
      gender: gender,
      wechat: wechat,
      city: city,
      sponsor: creatorId,
      parent: creatorId,
      birth_order: h.nextBirthOrder(creatorId),
      order_index: h.nextOrderIndex(creatorId),
      invited_by_link: link.id,
    });

    link.set('use_count', link.getInt('use_count') + 1);
    link.set('last_used_at', h.nowIso());
    $app.save(link);

    h.writeAudit('member', member.id, 'member.register', 'member', member.id, {}, {
      nickname: name,
      phone: phone,
      sponsor: creatorId,
      invited_by_link: link.id,
    });

    const authToken = member.newAuthToken();
    return e.json(200, {
      ok: true,
      data: {
        token: authToken,
        member: h.memberPublic(member),
      },
    });
  } catch (err) {
    return h.jsonError(e, 500, 'INTERNAL', String(err));
  }
});

// ---------------------------------------------------------------------------
// Current member
// ---------------------------------------------------------------------------

routerAdd('GET', '/api/me', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isMemberAuth(e.auth)) return h.jsonError(e, 401, 'AUTH_INVALID', '请先登录');
  return e.json(200, { ok: true, data: { member: h.memberPublic(e.auth) } });
}, $apis.requireAuth());

routerAdd('GET', '/api/me/tree', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isMemberAuth(e.auth)) return h.jsonError(e, 401, 'AUTH_INVALID', '请先登录');
  const tree = h.buildTree(e.auth, false);
  return e.json(200, {
    ok: true,
    data: {
      viewer: h.memberPublic(e.auth),
      nodes: tree.nodes,
      rootId: tree.rootId,
    },
  });
}, $apis.requireAuth());

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

routerAdd('GET', '/api/me/notifications', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isMemberAuth(e.auth)) return h.jsonError(e, 401, 'AUTH_INVALID', '请先登录');
  try {
    const list = $app.findRecordsByFilter(
      'notifications',
      "recipient_type = 'member' && recipient_id = {:id}",
      '-created',
      100,
      0,
      { id: e.auth.id },
    );
    const items = [];
    for (const record of list) {
      items.push(h.notificationPublic(record));
    }
    return e.json(200, {
      ok: true,
      data: {
        notifications: items,
        unread: items.filter((item) => !item.read_at).length,
      },
    });
  } catch (err) {
    return h.jsonError(e, 500, 'INTERNAL', String(err));
  }
}, $apis.requireAuth());

routerAdd('PATCH', '/api/me/notifications/{id}/read', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isMemberAuth(e.auth)) return h.jsonError(e, 401, 'AUTH_INVALID', '请先登录');
  const id = e.request.pathValue('id');
  let record;
  try {
    record = $app.findRecordById('notifications', id);
  } catch (err) {
    return h.jsonError(e, 404, 'NOT_FOUND', '通知不存在');
  }
  if (record.getString('recipient_type') !== 'member' || record.getString('recipient_id') !== e.auth.id) {
    return h.jsonError(e, 403, 'FORBIDDEN', '不能操作他人的通知');
  }
  if (!record.getString('read_at')) {
    record.set('read_at', h.nowIso());
    $app.save(record);
  }
  return e.json(200, { ok: true, data: { notification: h.notificationPublic(record) } });
}, $apis.requireAuth());

routerAdd('POST', '/api/me/notifications/read-all', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isMemberAuth(e.auth)) return h.jsonError(e, 401, 'AUTH_INVALID', '请先登录');
  const list = $app.findRecordsByFilter(
    'notifications',
    "recipient_type = 'member' && recipient_id = {:id}",
    '',
    500,
    0,
    { id: e.auth.id },
  );
  let changed = 0;
  list.forEach((record) => {
    if (record.getString('read_at')) return;
    record.set('read_at', h.nowIso());
    $app.save(record);
    changed += 1;
  });
  return e.json(200, { ok: true, data: { changed: changed } });
}, $apis.requireAuth());

// ---------------------------------------------------------------------------
// Invite links
// ---------------------------------------------------------------------------

routerAdd('GET', '/api/invite-links', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isMemberAuth(e.auth)) return h.jsonError(e, 401, 'AUTH_INVALID', '请先登录');
  const links = $app.findRecordsByFilter('invite_links', 'creator = {:creator}', '-expires_at', 100, 0, {
    creator: e.auth.id,
  });
  const out = links.map((link) => ({
    id: link.id,
    token: link.getString('token'),
    expires_at: link.getString('expires_at'),
    revoked_at: link.getString('revoked_at'),
    revoke_reason: link.getString('revoke_reason'),
    use_count: link.getInt('use_count'),
    last_used_at: link.getString('last_used_at'),
    status: h.linkStatus(link),
  }));
  return e.json(200, { ok: true, data: { links: out, active: out.filter((l) => l.status === 'active').length } });
}, $apis.requireAuth());

routerAdd('POST', '/api/invite-links', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isMemberAuth(e.auth)) return h.jsonError(e, 401, 'AUTH_INVALID', '请先登录');
  if (e.auth.getString('state') !== 'normal') return h.jsonError(e, 403, 'FORBIDDEN', '当前账号不能发链接');
  if (h.activeLinkCount(e.auth.id) >= 10) return h.jsonError(e, 409, 'LINK_LIMIT', '有效链接已达 10 条');

  const collection = $app.findCollectionByNameOrId('invite_links');
  const record = new Record(collection);
  record.set('token', $security.randomString(32));
  record.set('creator', e.auth.id);
  record.set('expires_at', new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString());
  record.set('use_count', 0);
  $app.save(record);

  h.writeAudit('member', e.auth.id, 'invite.create', 'invite_link', record.id, {}, {
    expires_at: record.getString('expires_at'),
  });

  return e.json(200, {
    ok: true,
    data: {
      link: {
        id: record.id,
        token: record.getString('token'),
        expires_at: record.getString('expires_at'),
        status: 'active',
      },
    },
  });
}, $apis.requireAuth());

routerAdd('DELETE', '/api/invite-links/{id}', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isMemberAuth(e.auth) && !h.isAdminAuth(e.auth)) {
    return h.jsonError(e, 401, 'AUTH_INVALID', '请先登录');
  }
  const id = e.request.pathValue('id');
  let link;
  try {
    link = $app.findRecordById('invite_links', id);
  } catch (err) {
    return h.jsonError(e, 404, 'NOT_FOUND', '链接不存在');
  }
  if (!h.isAdminAuth(e.auth) && link.getString('creator') !== e.auth.id) {
    return h.jsonError(e, 403, 'FORBIDDEN', '只能撤销自己的链接');
  }
  if (link.getString('revoked_at')) return e.json(200, { ok: true, data: { revoked: true } });

  link.set('revoked_at', h.nowIso());
  link.set('revoke_reason', 'manual');
  $app.save(link);
  h.writeAudit(h.isAdminAuth(e.auth) ? 'admin' : 'member', e.auth.id, 'invite.revoke', 'invite_link', link.id, {}, {});
  return e.json(200, { ok: true, data: { revoked: true } });
}, $apis.requireAuth());

routerAdd('GET', '/api/invite-links/{id}/registrations', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isMemberAuth(e.auth) && !h.isAdminAuth(e.auth)) {
    return h.jsonError(e, 401, 'AUTH_INVALID', '请先登录');
  }
  const id = e.request.pathValue('id');
  let link;
  try {
    link = $app.findRecordById('invite_links', id);
  } catch (err) {
    return h.jsonError(e, 404, 'NOT_FOUND', '链接不存在');
  }
  if (!h.isAdminAuth(e.auth) && link.getString('creator') !== e.auth.id) {
    return h.jsonError(e, 403, 'FORBIDDEN', '只能查看自己链接的注册明细');
  }
  const members = $app.findRecordsByFilter(
    'members',
    'invited_by_link = {:link}',
    'created',
    500,
    0,
    { link: id },
  );
  const items = members.map((member) => ({
    id: member.id,
    nickname: member.getString('nickname'),
    joined_at: member.getString('joined_at'),
    created: member.getString('created'),
  }));
  return e.json(200, { ok: true, data: { registrations: items, count: items.length } });
}, $apis.requireAuth());

routerAdd('GET', '/api/admin/invite-links', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isAdminAuth(e.auth)) return h.jsonError(e, 403, 'FORBIDDEN', '需要管理员权限');
  const links = $app.findRecordsByFilter('invite_links', '', '-expires_at', 500, 0, {});
  const items = links.map((link) => {
    let creatorNickname = '';
    try {
      creatorNickname = $app.findRecordById('members', link.getString('creator')).getString('nickname');
    } catch (err) {
      creatorNickname = '';
    }
    return {
      id: link.id,
      token: link.getString('token'),
      creator: link.getString('creator'),
      creator_nickname: creatorNickname,
      expires_at: link.getString('expires_at'),
      revoked_at: link.getString('revoked_at'),
      revoke_reason: link.getString('revoke_reason'),
      use_count: link.getInt('use_count'),
      last_used_at: link.getString('last_used_at'),
      status: h.linkStatus(link),
    };
  });
  return e.json(200, {
    ok: true,
    data: {
      links: items,
      active: items.filter((item) => item.status === 'active').length,
    },
  });
}, $apis.requireAuth());

routerAdd('DELETE', '/api/admin/invite-links/{id}', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isAdminAuth(e.auth)) return h.jsonError(e, 403, 'FORBIDDEN', '需要管理员权限');
  const id = e.request.pathValue('id');
  let link;
  try {
    link = $app.findRecordById('invite_links', id);
  } catch (err) {
    return h.jsonError(e, 404, 'NOT_FOUND', '链接不存在');
  }
  if (!link.getString('revoked_at')) {
    link.set('revoked_at', h.nowIso());
    link.set('revoke_reason', 'manual');
    $app.save(link);
    h.writeAudit('admin', e.auth.id, 'invite.revoke', 'invite_link', link.id, {}, {});
  }
  return e.json(200, { ok: true, data: { revoked: true } });
}, $apis.requireAuth());

// ---------------------------------------------------------------------------
// Node detail
// ---------------------------------------------------------------------------

routerAdd('GET', '/api/nodes/{id}', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isMemberAuth(e.auth) && !h.isAdminAuth(e.auth)) {
    return h.jsonError(e, 401, 'AUTH_INVALID', '请先登录');
  }
  const id = e.request.pathValue('id');
  let target;
  try {
    target = $app.findRecordById('members', id);
  } catch (err) {
    return h.jsonError(e, 404, 'NOT_VISIBLE', '节点不存在或不可见');
  }
  if (target.getString('state') === 'deleted' && !h.isAdminAuth(e.auth)) {
    return h.jsonError(e, 404, 'NOT_VISIBLE', '节点不存在或不可见');
  }

  const asAdmin = h.isAdminAuth(e.auth);
  let visible = true;
  if (!asAdmin) {
    const set = h.visibleIds(e.auth);
    visible = Boolean(set[id]);
  }
  if (!visible) return h.jsonError(e, 404, 'NOT_VISIBLE', '节点不存在或不可见');

  const rank = h.rankInfo(target.getString('rank'));
  const contactVisible =
    asAdmin ||
    e.auth.id === target.id ||
    target.getString('parent') === e.auth.id ||
    e.auth.getString('parent') === target.id;

  return e.json(200, {
    ok: true,
    data: {
      id: target.id,
      nickname: target.getString('nickname'),
      avatar: target.getString('avatar'),
      avatar_url: target.getString('avatar') ? '/api/avatar/' + target.id + '?v=' + encodeURIComponent(target.getString('avatar')) : '',
      joined_at: target.getString('joined_at'),
      rank: rank.id,
      rank_name: rank.name,
      rank_color: rank.color,
      state: target.getString('state') || 'normal',
      is_root: target.getBool('is_root'),
      gender: contactVisible ? target.getString('gender') : '',
      phone: contactVisible ? target.getString('phone') : '',
      wechat: contactVisible ? target.getString('wechat') : '',
      city: e.auth.id === target.id || asAdmin ? target.getString('city') : '',
      note: e.auth.id === target.id || asAdmin ? target.getString('note') : '',
      parent: target.getString('parent'),
      sponsor: target.getString('sponsor'),
    },
  });
}, $apis.requireAuth());

// ---------------------------------------------------------------------------
// Admin: create root
// ---------------------------------------------------------------------------

routerAdd('POST', '/api/admin/root', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isAdminAuth(e.auth)) return h.jsonError(e, 403, 'FORBIDDEN', '需要管理员权限');
  const existing = h.readSetting('root_member_id', '');
  if (existing) return h.jsonError(e, 409, 'ROOT_EXISTS', '根节点已存在');

  const body = e.requestInfo().body || {};
  const name = String(body.nickname || body.name || '').trim();
  const phone = String(body.phone || '').trim();
  const password = String(body.password || '');
  const gender = String(body.gender || '');
  if (!name || !phone || !password || !gender) return h.jsonError(e, 400, 'VALIDATION', '请填写完整资料');
  if (!h.validatePasswordStrength(password)) return h.jsonError(e, 400, 'VALIDATION', '密码至少 8 位，需包含字母和数字');
  if (gender !== 'male' && gender !== 'female') return h.jsonError(e, 400, 'VALIDATION', '请选择性别');
  if (!h.uniquePhone(phone)) return h.jsonError(e, 409, 'PHONE_TAKEN', '手机号已占用');

  const root = h.createMember({
    nickname: name,
    phone: phone,
    password: password,
    gender: gender,
    sponsor: '',
    parent: '',
    birth_order: 0,
    order_index: 0,
    is_root: true,
    rank: h.defaultRankId(),
  });
  h.writeSetting('root_member_id', root.id);
  h.writeAudit('admin', e.auth.id, 'member.create_root', 'member', root.id, {}, { nickname: name, phone: phone });
  return e.json(200, { ok: true, data: { member: h.memberPublic(root) } });
}, $apis.requireAuth());

// ---------------------------------------------------------------------------
// Admin: create node under a normal parent
// ---------------------------------------------------------------------------

routerAdd('POST', '/api/admin/nodes', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isAdminAuth(e.auth)) return h.jsonError(e, 403, 'FORBIDDEN', '需要管理员权限');
  const body = e.requestInfo().body || {};
  const parentId = String(body.parent_id || '').trim();
  const name = String(body.nickname || body.name || '').trim();
  const phone = String(body.phone || '').trim();
  const password = String(body.password || '');
  const gender = String(body.gender || '');
  if (!parentId) return h.jsonError(e, 400, 'VALIDATION', '缺少父节点');
  if (!name || !phone || !password || !gender) return h.jsonError(e, 400, 'VALIDATION', '请填写完整资料');
  if (!h.validatePasswordStrength(password)) return h.jsonError(e, 400, 'VALIDATION', '密码至少 8 位，需包含字母和数字');
  if (gender !== 'male' && gender !== 'female') return h.jsonError(e, 400, 'VALIDATION', '请选择性别');
  if (!h.uniquePhone(phone)) return h.jsonError(e, 409, 'PHONE_TAKEN', '手机号已占用');

  let parent;
  try {
    parent = $app.findRecordById('members', parentId);
  } catch (err) {
    return h.jsonError(e, 404, 'NOT_FOUND', '父节点不存在');
  }
  if (parent.getString('state') !== 'normal') return h.jsonError(e, 409, 'PARENT_STATE', '父节点当前不能新增下级');

  const member = h.createMember({
    nickname: name,
    phone: phone,
    password: password,
    gender: gender,
    sponsor: parentId,
    parent: parentId,
    birth_order: h.nextBirthOrder(parentId),
    order_index: h.nextOrderIndex(parentId),
  });
  h.writeAudit('admin', e.auth.id, 'member.create', 'member', member.id, {}, { nickname: name, phone: phone, parent: parentId });
  return e.json(200, { ok: true, data: { member: h.memberPublic(member) } });
}, $apis.requireAuth());

// ---------------------------------------------------------------------------
// Admin: tree (all non-deleted)
// ---------------------------------------------------------------------------

routerAdd('GET', '/api/admin/tree', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isAdminAuth(e.auth)) return h.jsonError(e, 403, 'FORBIDDEN', '需要管理员权限');
  const tree = h.buildTree(e.auth, true);
  return e.json(200, { ok: true, data: { nodes: tree.nodes, rootId: tree.rootId } });
}, $apis.requireAuth());

// ---------------------------------------------------------------------------
// Search: member only sees visible nodes; admin sees all non-deleted
// ---------------------------------------------------------------------------

routerAdd('GET', '/api/search', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isMemberAuth(e.auth) && !h.isAdminAuth(e.auth)) {
    return h.jsonError(e, 401, 'AUTH_INVALID', '请先登录');
  }
  const query = (e.requestInfo().query || {})['q'];
  const q = String(query || '').trim().toLowerCase();
  if (!q) return e.json(200, { ok: true, data: { results: [] } });

  const asAdmin = h.isAdminAuth(e.auth);
  let source = h.allLiveMembers();
  if (!asAdmin) {
    const visible = h.visibleIds(e.auth);
    source = source.filter((m) => Boolean(visible[m.id]));
  }

  const results = [];
  source.forEach((m) => {
    const name = m.getString('nickname').toLowerCase();
    const phone = m.getString('phone').toLowerCase();
    const matched = asAdmin ? name.indexOf(q) >= 0 || phone.indexOf(q) >= 0 : name.indexOf(q) >= 0;
    if (!matched) return;
    const rank = h.rankInfo(m.getString('rank'));
    results.push({
      id: m.id,
      nickname: m.getString('nickname'),
      rank_name: rank.name,
      rank_color: rank.color,
      state: m.getString('state') || 'normal',
      is_root: m.getBool('is_root'),
    });
  });

  results.sort((a, b) => a.nickname.localeCompare(b.nickname, 'zh-CN'));
  return e.json(200, { ok: true, data: { results: results.slice(0, 50) } });
}, $apis.requireAuth());

// ---------------------------------------------------------------------------
// Deletion requests
// ---------------------------------------------------------------------------

routerAdd('POST', '/api/deletion-requests', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isMemberAuth(e.auth)) return h.jsonError(e, 403, 'FORBIDDEN', '只有会员可以发起');
  if (e.auth.getString('state') !== 'normal') return h.jsonError(e, 409, 'ACCOUNT_STATE', '当前账号状态不能发起删除');

  const body = e.requestInfo().body || {};
  const targetId = String(body.target_id || '').trim();
  if (!targetId) return h.jsonError(e, 400, 'VALIDATION', '缺少目标节点');

  let target;
  try {
    target = $app.findRecordById('members', targetId);
  } catch (err) {
    return h.jsonError(e, 404, 'NOT_FOUND', '目标节点不存在');
  }
  if (target.getBool('is_root')) return h.jsonError(e, 403, 'ROOT_PROTECTED', '根节点不能删除');
  if (target.getString('parent') !== e.auth.id) return h.jsonError(e, 403, 'DELETE_NOT_CHILD', '只能对自己的直接下级发起');
  if (target.getString('state') !== 'normal') return h.jsonError(e, 409, 'TARGET_STATE', '目标当前状态不能发起删除');
  if (h.activeDeletionFor(targetId)) return h.jsonError(e, 409, 'DELETE_DUPLICATE', '该节点已有进行中的删除申请');
  if (h.recentRejection(e.auth.id, targetId)) return h.jsonError(e, 429, 'DELETE_COOLDOWN', '对方拒绝后 3 天内不能再次发起');

  const collection = $app.findCollectionByNameOrId('deletion_requests');
  const request = new Record(collection);
  request.set('requester', e.auth.id);
  request.set('target', targetId);
  request.set('status', 'pending');
  request.set('requested_at', h.nowIso());
  request.set('deadline_at', h.nowPlusDays(60));
  $app.save(request);

  target.set('state', 'pending');
  $app.save(target);

  h.revokeLinksForMember(targetId, 'target_request');
  h.createNotification(
    'member',
    targetId,
    'deletion.requested',
    '你的节点正在被申请删除',
    e.auth.getString('nickname') + ' 对你在网络中的节点发起了删除申请。请尽快处理：同意、暂缓或拒绝。',
    { request: request.id, requester: e.auth.id },
  );
  h.writeAudit('member', e.auth.id, 'deletion.request', 'deletion_request', request.id, {}, { target: targetId });
  return e.json(200, { ok: true, data: { request: h.deletionRequestPublic(request) } });
}, $apis.requireAuth());

routerAdd('GET', '/api/deletion-requests', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isMemberAuth(e.auth)) return h.jsonError(e, 403, 'FORBIDDEN', '只有会员可以查看');
  const outgoing = $app.findRecordsByFilter('deletion_requests', 'requester = {:r}', '', 200, 0, { r: e.auth.id });
  const incoming = $app.findRecordsByFilter('deletion_requests', 'target = {:t}', '', 200, 0, { t: e.auth.id });

  const withNames = (record) => {
    const out = h.deletionRequestPublic(record);
    try {
      out.requester_nickname = $app.findRecordById('members', record.getString('requester')).getString('nickname');
    } catch (err) {
      out.requester_nickname = '';
    }
    try {
      out.target_nickname = $app.findRecordById('members', record.getString('target')).getString('nickname');
    } catch (err) {
      out.target_nickname = '';
    }
    return out;
  };

  return e.json(200, {
    ok: true,
    data: {
      outgoing: outgoing.map(withNames),
      incoming: incoming.map(withNames),
    },
  });
}, $apis.requireAuth());

routerAdd('POST', '/api/deletion-requests/{id}/respond', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isMemberAuth(e.auth)) return h.jsonError(e, 403, 'FORBIDDEN', '只有会员可以处理');
  const id = e.request.pathValue('id');
  let request;
  try {
    request = $app.findRecordById('deletion_requests', id);
  } catch (err) {
    return h.jsonError(e, 404, 'NOT_FOUND', '申请不存在');
  }
  if (request.getString('target') !== e.auth.id) return h.jsonError(e, 403, 'FORBIDDEN', '只能处理针对自己的申请');

  const body = e.requestInfo().body || {};
  const action = String(body.action || '');
  const status = request.getString('status');
  if (status !== 'pending' && status !== 'grace') return h.jsonError(e, 409, 'REQUEST_DONE', '这条申请已结束');

  let target;
  try {
    target = $app.findRecordById('members', e.auth.id);
  } catch (err) {
    return h.jsonError(e, 404, 'NOT_FOUND', '账号不存在');
  }

  if (action === 'agree') {
    request.set('status', 'agreed');
    request.set('resolved_at', h.nowIso());
    request.set('resolved_by', 'member:' + e.auth.id);
    $app.save(request);
    h.deleteMember(target, 'member', e.auth.id);
    h.notifyAdmins('deletion.agreed', '会员已同意删除', target.getString('nickname') + ' 已同意删除，节点已移入回收站。', { request: id, target: target.id });
    h.writeAudit('member', e.auth.id, 'deletion.agree', 'deletion_request', id, {}, { target: target.id });
    return e.json(200, { ok: true, data: { request: h.deletionRequestPublic(request) } });
  }

  if (action === 'grace') {
    if (status !== 'pending') return h.jsonError(e, 409, 'REQUEST_DONE', '已经暂缓过，不能再选');
    const days = Number(body.grace_days);
    if (days !== 30 && days !== 60) return h.jsonError(e, 400, 'VALIDATION', '暂缓期只能选 30 天或 60 天');
    request.set('status', 'grace');
    request.set('grace_days', days);
    request.set('grace_started_at', h.nowIso());
    request.set('deadline_at', h.nowPlusDays(days));
    $app.save(request);
    target.set('state', 'grace');
    $app.save(target);
    h.createNotification('member', request.getString('requester'), 'deletion.grace', '对方选择了暂缓删除', target.getString('nickname') + ' 选择了暂缓 ' + days + ' 天。', { request: id, target: target.id });
    h.writeAudit('member', e.auth.id, 'deletion.grace', 'deletion_request', id, {}, { days: days });
    return e.json(200, { ok: true, data: { request: h.deletionRequestPublic(request) } });
  }

  if (action === 'reject') {
    request.set('status', 'rejected');
    request.set('resolved_at', h.nowIso());
    request.set('resolved_by', 'member:' + e.auth.id);
    $app.save(request);
    target.set('state', 'normal');
    $app.save(target);
    h.createNotification('member', request.getString('requester'), 'deletion.rejected', '对方拒绝了删除', target.getString('nickname') + ' 拒绝删除。3 天后才能再次发起。', { request: id, target: target.id });
    h.writeAudit('member', e.auth.id, 'deletion.reject', 'deletion_request', id, {}, { target: target.id });
    return e.json(200, { ok: true, data: { request: h.deletionRequestPublic(request) } });
  }

  return h.jsonError(e, 400, 'VALIDATION', 'action 必须是 agree、grace 或 reject');
}, $apis.requireAuth());

routerAdd('POST', '/api/deletion-requests/{id}/withdraw', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isMemberAuth(e.auth)) return h.jsonError(e, 403, 'FORBIDDEN', '只有会员可以撤回');
  const id = e.request.pathValue('id');
  let request;
  try {
    request = $app.findRecordById('deletion_requests', id);
  } catch (err) {
    return h.jsonError(e, 404, 'NOT_FOUND', '申请不存在');
  }
  if (request.getString('requester') !== e.auth.id) return h.jsonError(e, 403, 'FORBIDDEN', '只能撤回自己发起的申请');
  const status = request.getString('status');
  if (status !== 'pending' && status !== 'grace') return h.jsonError(e, 409, 'REQUEST_DONE', '这条申请已结束');

  request.set('status', 'withdrawn');
  request.set('resolved_at', h.nowIso());
  request.set('resolved_by', 'member:' + e.auth.id);
  $app.save(request);

  let target;
  try {
    target = $app.findRecordById('members', request.getString('target'));
    target.set('state', 'normal');
    $app.save(target);
  } catch (err) {
    // target may already be gone
  }

  h.createNotification('member', request.getString('target'), 'deletion.withdrawn', '删除申请已撤回', e.auth.getString('nickname') + ' 撤回了删除申请。', { request: id });
  h.writeAudit('member', e.auth.id, 'deletion.withdraw', 'deletion_request', id, {}, { target: request.getString('target') });
  return e.json(200, { ok: true, data: { request: h.deletionRequestPublic(request) } });
}, $apis.requireAuth());


// ---------------------------------------------------------------------------
// Admin: reject a pending / grace deletion request
// ---------------------------------------------------------------------------

routerAdd('POST', '/api/admin/deletion-requests/{id}/reject', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isAdminAuth(e.auth)) return h.jsonError(e, 403, 'FORBIDDEN', '需要管理员权限');
  const id = e.request.pathValue('id');
  let request;
  try {
    request = $app.findRecordById('deletion_requests', id);
  } catch (err) {
    return h.jsonError(e, 404, 'NOT_FOUND', '申请不存在');
  }
  const status = request.getString('status');
  if (status !== 'pending' && status !== 'grace') {
    return h.jsonError(e, 409, 'REQUEST_DONE', '这条申请已结束');
  }

  let target;
  try {
    target = $app.findRecordById('members', request.getString('target'));
  } catch (err) {
    return h.jsonError(e, 404, 'NOT_FOUND', '目标节点不存在');
  }
  if (target.getString('state') === 'deleted') {
    return h.jsonError(e, 409, 'TARGET_STATE', '目标节点已经删除');
  }

  const body = e.requestInfo().body || {};
  const note = String(body.note || '').trim();
  const beforeStatus = status;
  const beforeState = target.getString('state') || 'normal';

  request.set('status', 'rejected');
  request.set('resolved_at', h.nowIso());
  request.set('resolved_by', 'admin:' + e.auth.id);
  if (note) request.set('resolution_note', note);
  $app.save(request);

  target.set('state', 'normal');
  $app.save(target);

  const targetNickname = target.getString('nickname');
  let requesterNickname = '';
  try {
    requesterNickname = $app.findRecordById('members', request.getString('requester')).getString('nickname');
  } catch (err) {
    requesterNickname = '';
  }

  h.createNotification(
    'member',
    request.getString('requester'),
    'deletion.admin_reject',
    '管理员拒绝了删除申请',
    '管理员拒绝了针对 ' + targetNickname + ' 的删除申请，节点已恢复正常。',
    { request: id, target: target.id },
  );
  h.createNotification(
    'member',
    target.id,
    'deletion.admin_reject',
    '删除申请已被管理员拒绝',
    (requesterNickname || '对方') + ' 对你的删除申请已被管理员拒绝，你的节点恢复正常。',
    { request: id, requester: request.getString('requester') },
  );
  h.writeAudit(
    'admin',
    e.auth.id,
    'deletion.admin_reject',
    'deletion_request',
    id,
    { status: beforeStatus, state: beforeState },
    { status: 'rejected', state: 'normal', target: target.id, note: note },
  );
  return e.json(200, { ok: true, data: { request: h.deletionRequestPublic(request) } });
}, $apis.requireAuth());

// ---------------------------------------------------------------------------
// Admin: force delete / list requests / manual sweep
// ---------------------------------------------------------------------------

routerAdd('POST', '/api/admin/members/{id}/force-delete', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isAdminAuth(e.auth)) return h.jsonError(e, 403, 'FORBIDDEN', '需要管理员权限');
  const id = e.request.pathValue('id');
  let target;
  try {
    target = $app.findRecordById('members', id);
  } catch (err) {
    return h.jsonError(e, 404, 'NOT_FOUND', '节点不存在');
  }
  if (target.getBool('is_root')) return h.jsonError(e, 403, 'ROOT_PROTECTED', '根节点不能删除');
  if (target.getString('state') === 'deleted') return h.jsonError(e, 409, 'TARGET_STATE', '节点已经删除');

  const active = h.activeDeletionFor(id);
  if (active) {
    active.set('status', 'admin_deleted');
    active.set('resolved_at', h.nowIso());
    active.set('resolved_by', 'admin:' + e.auth.id);
    $app.save(active);
  }

  h.deleteMember(target, 'admin', e.auth.id);
  h.notifyAdmins('member.force_delete', '管理员强制删除', target.getString('nickname') + ' 已被强制删除，进入回收站。', { target: id });
  h.writeAudit('admin', e.auth.id, 'member.force_delete', 'member', id, {}, { target: id });
  return e.json(200, { ok: true, data: { deleted: true } });
}, $apis.requireAuth());

routerAdd('GET', '/api/admin/deletion-requests', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isAdminAuth(e.auth)) return h.jsonError(e, 403, 'FORBIDDEN', '需要管理员权限');
  const list = $app.findRecordsByFilter('deletion_requests', '', '', 500, 0, {});
  const data = list.map((record) => {
    const out = h.deletionRequestPublic(record);
    try {
      out.requester_nickname = $app.findRecordById('members', record.getString('requester')).getString('nickname');
    } catch (err) {
      out.requester_nickname = '';
    }
    try {
      out.target_nickname = $app.findRecordById('members', record.getString('target')).getString('nickname');
    } catch (err) {
      out.target_nickname = '';
    }
    return out;
  });
  return e.json(200, { ok: true, data: { requests: data } });
}, $apis.requireAuth());

routerAdd('POST', '/api/admin/deletion-sweep', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isAdminAuth(e.auth)) return h.jsonError(e, 403, 'FORBIDDEN', '需要管理员权限');
  const count = h.sweepDeletions();
  return e.json(200, { ok: true, data: { processed: count } });
}, $apis.requireAuth());

// ---------------------------------------------------------------------------
// Periodic sweep: auto delete expired pending/grace requests
// ---------------------------------------------------------------------------

cronAdd('deletion_sweep', '*/1 * * * *', (e) => {
  const h = require(__hooks + '/lib.js');
  h.sweepDeletions();
});

routerAdd('POST', '/api/admin/members/{id}/restore', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isAdminAuth(e.auth)) return h.jsonError(e, 403, 'FORBIDDEN', '需要管理员权限');
  const id = e.request.pathValue('id');
  let target;
  try {
    target = $app.findRecordById('members', id);
  } catch (err) {
    return h.jsonError(e, 404, 'NOT_FOUND', '节点不存在');
  }
  if (target.getBool('is_root')) return h.jsonError(e, 403, 'ROOT_PROTECTED', '根节点不能恢复操作');
  if (target.getString('state') !== 'deleted') return h.jsonError(e, 409, 'TARGET_STATE', '节点没有删除');

  try {
    h.restoreMember(target, 'admin', e.auth.id);
    const fresh = $app.findRecordById('members', id);
    return e.json(200, { ok: true, data: { member: h.memberPublic(fresh) } });
  } catch (err) {
    return h.jsonError(e, 409, 'RESTORE_FAILED', String(err));
  }
}, $apis.requireAuth());

routerAdd('GET', '/api/admin/recycle', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isAdminAuth(e.auth)) return h.jsonError(e, 403, 'FORBIDDEN', '需要管理员权限');
  const all = $app.findAllRecords('members');
  const deleted = all.filter((m) => m.getString('state') === 'deleted');
  const data = deleted.map((m) => {
    const out = h.memberPublic(m);
    out.deleted_at = m.getString('deleted_at');
    out.deleted_by = m.getString('deleted_by');
    return out;
  });
  return e.json(200, { ok: true, data: { members: data } });
}, $apis.requireAuth());

routerAdd('GET', '/api/admin/members', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isAdminAuth(e.auth)) return h.jsonError(e, 403, 'FORBIDDEN', '需要管理员权限');
  const all = $app.findAllRecords('members');
  return e.json(200, { ok: true, data: { members: all.map((m) => h.memberPublic(m)) } });
}, $apis.requireAuth());

// ---------------------------------------------------------------------------
// Member profile editing (self)
// ---------------------------------------------------------------------------

routerAdd('PATCH', '/api/me', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isMemberAuth(e.auth)) return h.jsonError(e, 401, 'AUTH_INVALID', '请先登录');
  let record;
  try {
    record = $app.findRecordById('members', e.auth.id);
  } catch (err) {
    return h.jsonError(e, 404, 'NOT_FOUND', '账号不存在');
  }
  if (record.getString('state') !== 'normal') {
    return h.jsonError(e, 409, 'ACCOUNT_STATE', '当前账号状态不能修改资料');
  }

  const body = e.requestInfo().body || {};
  const has = (key) => body[key] !== undefined && body[key] !== null;
  const before = h.memberAudit(record);

  let nickname = record.getString('nickname');
  if (has('nickname')) nickname = String(body.nickname || '').trim();
  if (!nickname) return h.jsonError(e, 400, 'VALIDATION', '请填写昵称');
  if (Array.from(nickname).length > 40) return h.jsonError(e, 400, 'VALIDATION', '昵称最多 40 个字符');

  let gender = record.getString('gender');
  if (has('gender')) gender = String(body.gender || '');
  if (gender !== 'male' && gender !== 'female') return h.jsonError(e, 400, 'VALIDATION', '请选择性别');

  let joined = record.getString('joined_at');
  if (has('joined_at')) joined = String(body.joined_at || '').trim();
  if (!joined) return h.jsonError(e, 400, 'VALIDATION', '请选择加入日期');
  if (joined.slice(0, 10) > h.todayAsia()) return h.jsonError(e, 400, 'VALIDATION', '加入日期不能晚于今天');

  let rankId = record.getString('rank');
  if (has('rank')) rankId = String(body.rank || '').trim();
  if (!h.validRankId(rankId)) return h.jsonError(e, 400, 'VALIDATION', '请选择职级');

  record.set('nickname', nickname);
  record.set('gender', gender);
  if (has('wechat')) record.set('wechat', String(body.wechat || '').trim());
  if (has('city')) record.set('city', String(body.city || '').trim());
  record.set('joined_at', joined);
  record.set('rank', rankId);
  if (has('note')) record.set('note', String(body.note || '').trim());
  $app.save(record);

  const after = h.memberAudit(record);
  h.writeAudit('member', record.id, 'member.update', 'member', record.id, before, after);
  if (before.rank !== after.rank) {
    h.writeAudit('member', record.id, 'member.rank_change', 'member', record.id, { rank: before.rank, rank_name: before.rank_name }, { rank: after.rank, rank_name: after.rank_name });
  }
  return e.json(200, { ok: true, data: { member: h.memberPublic(record) } });
}, $apis.requireAuth());

// ---------------------------------------------------------------------------
// Admin: edit any member profile (including phone)
// ---------------------------------------------------------------------------

routerAdd('PATCH', '/api/admin/members/{id}', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isAdminAuth(e.auth)) return h.jsonError(e, 403, 'FORBIDDEN', '需要管理员权限');
  const id = e.request.pathValue('id');
  let record;
  try {
    record = $app.findRecordById('members', id);
  } catch (err) {
    return h.jsonError(e, 404, 'NOT_FOUND', '节点不存在');
  }

  const body = e.requestInfo().body || {};
  const has = (key) => body[key] !== undefined && body[key] !== null;
  const before = h.memberAudit(record);

  let nickname = record.getString('nickname');
  if (has('nickname')) nickname = String(body.nickname || '').trim();
  if (!nickname) return h.jsonError(e, 400, 'VALIDATION', '请填写昵称');
  if (Array.from(nickname).length > 40) return h.jsonError(e, 400, 'VALIDATION', '昵称最多 40 个字符');

  let gender = record.getString('gender');
  if (has('gender')) gender = String(body.gender || '');
  if (gender !== 'male' && gender !== 'female') return h.jsonError(e, 400, 'VALIDATION', '请选择性别');

  let joined = record.getString('joined_at');
  if (has('joined_at')) joined = String(body.joined_at || '').trim();
  if (!joined) return h.jsonError(e, 400, 'VALIDATION', '请选择加入日期');
  if (joined.slice(0, 10) > h.todayAsia()) return h.jsonError(e, 400, 'VALIDATION', '加入日期不能晚于今天');

  let rankId = record.getString('rank');
  if (has('rank')) rankId = String(body.rank || '').trim();
  if (!h.validRankId(rankId)) return h.jsonError(e, 400, 'VALIDATION', '请选择职级');

  let phone = record.getString('phone');
  if (has('phone')) phone = String(body.phone || '').trim();
  if (!/^[0-9+\- ]{6,20}$/.test(phone)) return h.jsonError(e, 400, 'VALIDATION', '手机号格式不正确');
  if (phone !== record.getString('phone') && h.phoneTakenByOther(phone, record.id)) {
    return h.jsonError(e, 409, 'PHONE_TAKEN', '手机号已占用');
  }

  record.set('nickname', nickname);
  record.set('gender', gender);
  if (has('wechat')) record.set('wechat', String(body.wechat || '').trim());
  if (has('city')) record.set('city', String(body.city || '').trim());
  record.set('joined_at', joined);
  record.set('rank', rankId);
  if (has('note')) record.set('note', String(body.note || '').trim());
  if (phone !== record.getString('phone')) {
    record.set('phone', phone);
    record.set('email', phone + '@member.local');
    record.set('token_version', record.getInt('token_version') + 1);
  }
  $app.save(record);

  const after = h.memberAudit(record);
  h.writeAudit('admin', e.auth.id, 'member.update', 'member', record.id, before, after);
  if (before.rank !== after.rank) {
    h.writeAudit('admin', e.auth.id, 'member.rank_change', 'member', record.id, { rank: before.rank, rank_name: before.rank_name }, { rank: after.rank, rank_name: after.rank_name });
  }
  if (before.phone !== after.phone) {
    h.writeAudit('admin', e.auth.id, 'member.phone_change', 'member', record.id, { phone: before.phone }, { phone: after.phone });
  }
  return e.json(200, { ok: true, data: { member: h.memberPublic(record) } });
}, $apis.requireAuth());

// ---------------------------------------------------------------------------
// Ranks for signed-in members and admins
// ---------------------------------------------------------------------------

routerAdd('GET', '/api/ranks', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isMemberAuth(e.auth) && !h.isAdminAuth(e.auth)) return h.jsonError(e, 401, 'AUTH_INVALID', '请先登录');
  const list = h.adminRankList();
  return e.json(200, {
    ok: true,
    data: {
      ranks: list.map((r) => ({ id: r.id, name: r.getString('name'), color: r.getString('color'), sort_order: r.getInt('sort_order') })),
    },
  });
}, $apis.requireAuth());

// ---------------------------------------------------------------------------
// Admin: ranks
// ---------------------------------------------------------------------------

routerAdd('GET', '/api/admin/ranks', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isAdminAuth(e.auth)) return h.jsonError(e, 403, 'FORBIDDEN', '需要管理员权限');
  const list = h.adminRankList();
  const ranks = list.map((r) => ({
    id: r.id,
    name: r.getString('name'),
    color: r.getString('color'),
    sort_order: r.getInt('sort_order'),
    member_count: h.rankMemberCount(r.id),
  }));
  return e.json(200, { ok: true, data: { ranks: ranks, default_rank_id: h.defaultRankId() } });
}, $apis.requireAuth());

routerAdd('GET', '/api/admin/settings', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isAdminAuth(e.auth)) return h.jsonError(e, 403, 'FORBIDDEN', '需要管理员权限');
  const defaultRankId = h.defaultRankId();
  const info = h.rankInfo(defaultRankId);
  return e.json(200, {
    ok: true,
    data: {
      default_rank_id: defaultRankId,
      default_rank: info,
    },
  });
}, $apis.requireAuth());

routerAdd('PATCH', '/api/admin/settings', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isAdminAuth(e.auth)) return h.jsonError(e, 403, 'FORBIDDEN', '需要管理员权限');
  const body = e.requestInfo().body || {};
  const defaultRankId = String(body.default_rank_id || '').trim();
  if (!defaultRankId) return h.jsonError(e, 400, 'VALIDATION', '请选择默认职级');
  if (!h.validRankId(defaultRankId)) return h.jsonError(e, 400, 'VALIDATION', '职级不存在');
  const before = h.defaultRankId();
  h.writeSetting('default_rank_id', defaultRankId);
  const info = h.rankInfo(defaultRankId);
  h.writeAudit('admin', e.auth.id, 'settings.update', 'settings', 'default_rank_id', { default_rank_id: before }, { default_rank_id: defaultRankId, name: info.name });
  return e.json(200, { ok: true, data: { default_rank_id: defaultRankId, default_rank: info } });
}, $apis.requireAuth());

routerAdd('POST', '/api/admin/ranks', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isAdminAuth(e.auth)) return h.jsonError(e, 403, 'FORBIDDEN', '需要管理员权限');
  const body = e.requestInfo().body || {};
  const name = String(body.name || '').trim();
  const color = String(body.color || '').trim().toUpperCase();
  if (!name) return h.jsonError(e, 400, 'VALIDATION', '请填写职级名称');
  if (Array.from(name).length > 80) return h.jsonError(e, 400, 'VALIDATION', '职级名称最多 80 个字符');
  if (!/^#[0-9A-F]{6}$/.test(color)) return h.jsonError(e, 400, 'VALIDATION', '颜色格式应为 #RRGGBB');
  if (h.rankNameTaken(name, '')) return h.jsonError(e, 409, 'RANK_NAME_TAKEN', '职级名称已存在');
  if (h.rankColorTaken(color, '')) return h.jsonError(e, 409, 'RANK_COLOR_TAKEN', '职级颜色已存在');

  let sortOrder = Number(body.sort_order);
  if (!Number.isFinite(sortOrder)) {
    const list = h.adminRankList();
    let max = -1;
    list.forEach((r) => {
      if (r.getInt('sort_order') > max) max = r.getInt('sort_order');
    });
    sortOrder = max + 1;
  }

  const record = new Record($app.findCollectionByNameOrId('ranks'));
  record.set('name', name);
  record.set('color', color);
  record.set('sort_order', Math.round(sortOrder));
  $app.save(record);
  h.writeAudit('admin', e.auth.id, 'rank.create', 'rank', record.id, {}, { name: name, color: color, sort_order: Math.round(sortOrder) });
  return e.json(200, { ok: true, data: { rank: { id: record.id, name: name, color: color, sort_order: record.getInt('sort_order'), member_count: 0 } } });
}, $apis.requireAuth());

routerAdd('PATCH', '/api/admin/ranks/{id}', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isAdminAuth(e.auth)) return h.jsonError(e, 403, 'FORBIDDEN', '需要管理员权限');
  const id = e.request.pathValue('id');
  let record;
  try {
    record = $app.findRecordById('ranks', id);
  } catch (err) {
    return h.jsonError(e, 404, 'NOT_FOUND', '职级不存在');
  }
  const body = e.requestInfo().body || {};
  const before = { name: record.getString('name'), color: record.getString('color'), sort_order: record.getInt('sort_order') };
  const name = body.name !== undefined ? String(body.name || '').trim() : before.name;
  const color = body.color !== undefined ? String(body.color || '').trim().toUpperCase() : before.color;
  const sortOrder = body.sort_order !== undefined && Number.isFinite(Number(body.sort_order)) ? Math.round(Number(body.sort_order)) : before.sort_order;
  if (!name) return h.jsonError(e, 400, 'VALIDATION', '请填写职级名称');
  if (!/^#[0-9A-F]{6}$/.test(color)) return h.jsonError(e, 400, 'VALIDATION', '颜色格式应为 #RRGGBB');
  if (h.rankNameTaken(name, id)) return h.jsonError(e, 409, 'RANK_NAME_TAKEN', '职级名称已存在');
  if (h.rankColorTaken(color, id)) return h.jsonError(e, 409, 'RANK_COLOR_TAKEN', '职级颜色已存在');
  record.set('name', name);
  record.set('color', color);
  record.set('sort_order', sortOrder);
  $app.save(record);
  h.writeAudit('admin', e.auth.id, 'rank.update', 'rank', record.id, before, { name: name, color: color, sort_order: sortOrder });
  return e.json(200, { ok: true, data: { rank: { id: record.id, name: name, color: color, sort_order: sortOrder, member_count: h.rankMemberCount(record.id) } } });
}, $apis.requireAuth());

routerAdd('DELETE', '/api/admin/ranks/{id}', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isAdminAuth(e.auth)) return h.jsonError(e, 403, 'FORBIDDEN', '需要管理员权限');
  const id = e.request.pathValue('id');
  let record;
  try {
    record = $app.findRecordById('ranks', id);
  } catch (err) {
    return h.jsonError(e, 404, 'NOT_FOUND', '职级不存在');
  }
  const query = e.requestInfo().query || {};
  const body = e.requestInfo().body || {};
  const replacementId = String(body.replacement_id || query.replacement_id || '').trim();

  const allRanks = $app.findAllRecords('ranks');
  if (allRanks.length <= 1) return h.jsonError(e, 409, 'RANK_LAST', '至少要保留一个职级');
  if (!replacementId) return h.jsonError(e, 400, 'REPLACEMENT_REQUIRED', '删除职级需要选择替代职级');
  if (replacementId === id) return h.jsonError(e, 400, 'VALIDATION', '替代职级不能是自身');
  let replacement;
  try {
    replacement = $app.findRecordById('ranks', replacementId);
  } catch (err) {
    return h.jsonError(e, 404, 'NOT_FOUND', '替代职级不存在');
  }

  const all = $app.findAllRecords('members');
  let affected = 0;
  all.forEach((m) => {
    if (m.getString('rank') === id) {
      m.set('rank', replacementId);
      $app.save(m);
      affected += 1;
    }
  });
  if (h.defaultRankId() === id) h.writeSetting('default_rank_id', replacementId);
  const before = { name: record.getString('name'), color: record.getString('color'), sort_order: record.getInt('sort_order') };
  $app.delete(record);
  h.writeAudit('admin', e.auth.id, 'rank.delete', 'rank', id, before, { replacement_id: replacementId, replacement_name: replacement.getString('name'), affected: affected });
  return e.json(200, { ok: true, data: { deleted: true, affected: affected } });
}, $apis.requireAuth());

// ---------------------------------------------------------------------------
// Admin: audit log
// ---------------------------------------------------------------------------

routerAdd('GET', '/api/admin/audit', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isAdminAuth(e.auth)) return h.jsonError(e, 403, 'FORBIDDEN', '需要管理员权限');
  const query = e.requestInfo().query || {};
  const limit = Math.min(200, Math.max(1, Number(query.limit) || 50));
  const offset = Math.max(0, Number(query.offset) || 0);
  const action = String(query.action || '').trim();
  let filter = '';
  const params = {};
  if (action) {
    filter = 'action = {:action}';
    params.action = action;
  }
  let list;
  try {
    list = $app.findRecordsByFilter('audit_logs', filter, '-created', limit, offset, params);
  } catch (err) {
    return h.jsonError(e, 500, 'INTERNAL', String(err));
  }
  const logs = list.map((record) => {
    let before = record.get('before');
    let after = record.get('after');
    if (typeof before === 'string') {
      try { before = JSON.parse(before); } catch (err) { before = {}; }
    }
    if (typeof after === 'string') {
      try { after = JSON.parse(after); } catch (err) { after = {}; }
    }
    let targetLabel = h.auditTargetLabel(record);
    if ((!targetLabel || targetLabel === record.getString('target_id')) && before && before.name) targetLabel = before.name;
    return {
      id: record.id,
      actor_type: record.getString('actor_type'),
      actor_id: record.getString('actor_id'),
      actor_label: h.auditActorLabel(record),
      action: record.getString('action'),
      target_type: record.getString('target_type'),
      target_id: record.getString('target_id'),
      target_label: targetLabel,
      before: before || {},
      after: after || {},
      created: record.getString('created'),
    };
  });
  return e.json(200, { ok: true, data: { logs: logs, limit: limit, offset: offset, has_more: list.length === limit } });
}, $apis.requireAuth());

// ---------------------------------------------------------------------------
// Avatars
// ---------------------------------------------------------------------------

routerAdd('POST', '/api/me/avatar', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isMemberAuth(e.auth)) return h.jsonError(e, 401, 'AUTH_INVALID', '请先登录');
  let record;
  try {
    record = $app.findRecordById('members', e.auth.id);
  } catch (err) {
    return h.jsonError(e, 404, 'NOT_FOUND', '账号不存在');
  }
  if (record.getString('state') !== 'normal') {
    return h.jsonError(e, 409, 'ACCOUNT_STATE', '当前账号状态不能修改头像');
  }
  const error = h.saveAvatar(e, record);
  if (error) return error;
  h.writeAudit('member', record.id, 'member.avatar', 'member', record.id, {}, { avatar: 'updated' });
  return e.json(200, { ok: true, data: { member: h.memberPublic(record) } });
}, $apis.requireAuth());

routerAdd('POST', '/api/admin/members/{id}/avatar', (e) => {
    const h = require(__hooks + '/lib.js');
  if (!h.isAdminAuth(e.auth)) return h.jsonError(e, 403, 'FORBIDDEN', '需要管理员权限');
  const id = e.request.pathValue('id');
  let record;
  try {
    record = $app.findRecordById('members', id);
  } catch (err) {
    return h.jsonError(e, 404, 'NOT_FOUND', '节点不存在');
  }
  const error = h.saveAvatar(e, record);
  if (error) return error;
  h.writeAudit('admin', e.auth.id, 'member.avatar', 'member', record.id, {}, { avatar: 'updated' });
  return e.json(200, { ok: true, data: { member: h.memberPublic(record) } });
}, $apis.requireAuth());

routerAdd('GET', '/api/avatar/{id}', (e) => {
    const h = require(__hooks + '/lib.js');
  const id = e.request.pathValue('id');
  let record;
  try {
    record = $app.findRecordById('members', id);
  } catch (err) {
    return e.json(404, { ok: false, error: { code: 'NOT_FOUND', message: '没有头像' } });
  }
  const file = record.getString('avatar');
  if (!file) return e.json(404, { ok: false, error: { code: 'NOT_FOUND', message: '没有头像' } });
  const path = $app.dataDir() + '/storage/' + record.collection().id + '/' + record.id + '/' + file;
  let bytes;
  try {
    bytes = $os.readFile(path);
  } catch (err) {
    return e.json(404, { ok: false, error: { code: 'NOT_FOUND', message: '头像文件不存在' } });
  }
  e.blob(200, h.avatarMime(file), bytes);
});
