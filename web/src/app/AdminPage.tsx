import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, ApiError, setToken } from '../api/client';

export function AdminPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [authed, setAuthed] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const treeQuery = useQuery({
    queryKey: ['admin-tree'],
    queryFn: api.adminTree,
    enabled: authed,
    retry: false,
  });

  const login = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const result = await api.loginAdmin(username.trim(), password);
      setToken(result.token);
      setAuthed(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '登录失败');
    } finally {
      setLoading(false);
    }
  };

  if (!authed) {
    return (
      <div className="auth-page">
        <div className="auth-glow auth-glow-a" />
        <form className="auth-card" onSubmit={login}>
          <div className="auth-brand">
            <div className="app-brand-mark">盛</div>
            <div>
              <div className="auth-title">管理端</div>
              <div className="auth-sub">安利市场网络图</div>
            </div>
          </div>
          <div className="auth-heading">管理员登录</div>
          <label className="field">
            <span>用户名 / 启动邮箱</span>
            <input value={username} onChange={(e) => setUsername(e.target.value)} required />
          </label>
          <label className="field">
            <span>密码</span>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </label>
          {error && <div className="form-error">{error}</div>}
          <button className="btn btn-primary btn-full" type="submit" disabled={loading}>
            {loading ? '登录中...' : '登录'}
          </button>
          <div className="auth-foot">第一版权限：超级管理员。</div>
        </form>
      </div>
    );
  }

  if (treeQuery.isLoading) {
    return <div className="admin-page"><div className="canvas-state">加载全树…</div></div>;
  }

  if (treeQuery.isError) {
    return (
      <div className="admin-page">
        <div className="canvas-state">
          {treeQuery.error instanceof ApiError ? treeQuery.error.message : '加载失败'}
        </div>
        <button className="btn btn-ghost" type="button" onClick={() => { setToken(null); setAuthed(false); }}>
          重新登录
        </button>
      </div>
    );
  }

  const data = treeQuery.data;
  const hasRoot = Boolean(data?.rootId);

  return (
    <div className="admin-page">
      <header className="app-bar app-bar-static">
        <div className="app-brand">
          <div className="app-brand-mark">盛</div>
          <div>
            <div className="app-brand-title">管理端</div>
            <div className="app-brand-sub">安利市场网络图</div>
          </div>
        </div>
        <button className="btn btn-ghost" type="button" onClick={() => { setToken(null); setAuthed(false); }}>
          退出
        </button>
      </header>

      {!hasRoot && (
        <div className="admin-card">
          <div className="auth-heading">创建根节点</div>
          <div className="auth-hint">系统还是空的。根节点是真实会员，不是管理员；创建后不可删除。</div>
          <RootForm onCreated={() => treeQuery.refetch()} />
        </div>
      )}

      {hasRoot && (
        <div className="admin-card">
          <div className="auth-heading">根节点已创建</div>
          <div className="auth-hint">当前节点数：{data?.nodes.length ?? 0}。管理端全树画布、成员管理、职级管理、回收站、审计日志待接。</div>
        </div>
      )}
    </div>
  );
}

function RootForm({ onCreated }: { onCreated: () => void }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [gender, setGender] = useState('male');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      await api.adminRoot({ name: name.trim(), phone: phone.trim(), password, gender });
      onCreated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '创建失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form className="admin-form" onSubmit={submit}>
      <label className="field">
        <span>创始人姓名</span>
        <input value={name} onChange={(e) => setName(e.target.value)} required />
      </label>
      <label className="field">
        <span>手机号</span>
        <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" required />
      </label>
      <label className="field">
        <span>密码</span>
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="至少 8 位，含字母和数字" required />
      </label>
      <label className="field">
        <span>性别</span>
        <select value={gender} onChange={(e) => setGender(e.target.value)}>
          <option value="male">男</option>
          <option value="female">女</option>
        </select>
      </label>
      {error && <div className="form-error">{error}</div>}
      <button className="btn btn-primary btn-full" type="submit" disabled={loading}>
        {loading ? '创建中...' : '创建根节点'}
      </button>
    </form>
  );
}
