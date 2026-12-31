import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { useAuthStore } from './auth';

export function LoginPage() {
  const navigate = useNavigate();
  const token = useAuthStore((s) => s.token);
  const setAuthToken = useAuthStore((s) => s.setAuthToken);
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (token) return <Navigate to="/" replace />;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const result = await api.loginMember(phone.trim(), password);
      setAuthToken(result.token);
      localStorage.removeItem('amway-admin-session');
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '登录失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-glow auth-glow-a" />
      <div className="auth-glow auth-glow-b" />
      <form className="auth-card" onSubmit={submit}>
        <div className="auth-brand">
          <div className="app-brand-mark">盛</div>
          <div>
            <div className="auth-title">安利市场网络图</div>
            <div className="auth-sub">盛和系统 · 伙伴网络</div>
          </div>
        </div>

        <div className="auth-heading">登录</div>
        <div className="auth-hint">用注册时填写的手机号登录。</div>

        <label className="field">
          <span>手机号</span>
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            inputMode="tel"
            autoComplete="tel"
            placeholder="13800000000"
            required
          />
        </label>

        <label className="field">
          <span>密码</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            placeholder="至少 8 位"
            required
          />
        </label>

        {error && <div className="form-error">{error}</div>}

        <button className="btn btn-primary btn-full" type="submit" disabled={loading}>
          {loading ? '登录中...' : '登录'}
        </button>

        <div className="auth-foot">
          没有账号？找上级要注册链接。
          <Link to="/admin" className="auth-admin-link">管理员入口</Link>
        </div>
      </form>
    </div>
  );
}
