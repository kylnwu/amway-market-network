import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { useAuthStore } from './auth';

export function RegisterPage() {
  const { token = '' } = useParams();
  const navigate = useNavigate();
  const setAuthToken = useAuthStore((s) => s.setAuthToken);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [gender, setGender] = useState('male');
  const [wechat, setWechat] = useState('');
  const [city, setCity] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const result = await api.register({
        token,
        nickname: name.trim(),
        phone: phone.trim(),
        password,
        gender,
        wechat: wechat.trim(),
        city: city.trim(),
      });
      setAuthToken(result.token);
      localStorage.removeItem('amway-admin-session');
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '注册失败');
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <div className="auth-title">链接无效</div>
          <div className="auth-hint">缺少注册链接，请让你的上级重新发一条。</div>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-page">
      <div className="auth-glow auth-glow-a" />
      <div className="auth-glow auth-glow-b" />
      <form className="auth-card auth-card-wide" onSubmit={submit}>
        <div className="auth-brand">
          <div className="app-brand-mark">盛</div>
          <div>
            <div className="auth-title">加入伙伴网络</div>
            <div className="auth-sub">安利市场网络图</div>
          </div>
        </div>

        <div className="auth-hint">填完提交，自动成为发链接伙伴的直接下级，并自动登录。</div>

        <div className="field-row">
          <label className="field">
            <span>昵称 *</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="昵称最多 3 个字会显示在圆圈里" required />
          </label>
          <label className="field">
            <span>手机号 *</span>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" placeholder="登录账号" required />
          </label>
        </div>

        <div className="field-row">
          <label className="field">
            <span>密码 *</span>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" placeholder="至少 8 位，含字母和数字" required />
          </label>
          <label className="field">
            <span>性别 *</span>
            <select value={gender} onChange={(e) => setGender(e.target.value)}>
              <option value="male">男</option>
              <option value="female">女</option>
            </select>
          </label>
        </div>

        <div className="field-row">
          <label className="field">
            <span>微信号（选填）</span>
            <input value={wechat} onChange={(e) => setWechat(e.target.value)} placeholder="方便伙伴联系你" />
          </label>
          <label className="field">
            <span>城市（选填）</span>
            <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="北京" />
          </label>
        </div>

        {error && <div className="form-error">{error}</div>}

        <button className="btn btn-primary btn-full" type="submit" disabled={loading}>
          {loading ? '提交中...' : '提交并进入'}
        </button>

        <div className="auth-foot">注册即表示你确认以上信息真实，后续可自己修改。</div>
      </form>
    </div>
  );
}
