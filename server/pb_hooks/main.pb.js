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
// Register (invite link)
// ---------------------------------------------------------------------------

routerAdd('POST', '/api/register', (e) => {
    const h = require(__hooks + '/lib.js');
  try {
    const body = e.requestInfo().body || {};
    const token = String(body.token || '').trim();
    const name = String(body.name || '').trim();
    const phone = String(body.phone || '').trim();
    const password = String(body.password || '');
    const gender = String(body.gender || '');
    const wechat = String(body.wechat || '').trim();
    const city = String(body.city || '').trim();

    if (!token) return h.jsonError(e, 400, 'VALIDATION', '缺少注册链接');
    if (!name) return h.jsonError(e, 400, 'VALIDATION', '请填写姓名');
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
      name: name,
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
      name: name,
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
      name: target.getString('name'),
      avatar: target.getString('avatar'),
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
  const name = String(body.name || '').trim();
  const phone = String(body.phone || '').trim();
  const password = String(body.password || '');
  const gender = String(body.gender || '');
  if (!name || !phone || !password || !gender) return h.jsonError(e, 400, 'VALIDATION', '请填写完整资料');
  if (!h.validatePasswordStrength(password)) return h.jsonError(e, 400, 'VALIDATION', '密码至少 8 位，需包含字母和数字');
  if (gender !== 'male' && gender !== 'female') return h.jsonError(e, 400, 'VALIDATION', '请选择性别');
  if (!h.uniquePhone(phone)) return h.jsonError(e, 409, 'PHONE_TAKEN', '手机号已占用');

  const root = h.createMember({
    name: name,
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
  h.writeAudit('admin', e.auth.id, 'member.create_root', 'member', root.id, {}, { name: name, phone: phone });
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
  const name = String(body.name || '').trim();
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
    name: name,
    phone: phone,
    password: password,
    gender: gender,
    sponsor: parentId,
    parent: parentId,
    birth_order: h.nextBirthOrder(parentId),
    order_index: h.nextOrderIndex(parentId),
  });
  h.writeAudit('admin', e.auth.id, 'member.create', 'member', member.id, {}, { name: name, phone: phone, parent: parentId });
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
    const name = m.getString('name').toLowerCase();
    const phone = m.getString('phone').toLowerCase();
    const matched = asAdmin ? name.indexOf(q) >= 0 || phone.indexOf(q) >= 0 : name.indexOf(q) >= 0;
    if (!matched) return;
    const rank = h.rankInfo(m.getString('rank'));
    results.push({
      id: m.id,
      name: m.getString('name'),
      rank_name: rank.name,
      rank_color: rank.color,
      state: m.getString('state') || 'normal',
      is_root: m.getBool('is_root'),
    });
  });

  results.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
  return e.json(200, { ok: true, data: { results: results.slice(0, 50) } });
}, $apis.requireAuth());
