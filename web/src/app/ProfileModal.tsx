import { useState, type FormEvent } from 'react';
import { ApiError, type ProfilePayload, type Rank } from '../api/client';

const TODAY = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);

interface Props {
  title: string;
  subtitle?: string;
  initial: ProfilePayload;
  ranks: Rank[];
  phoneEditable?: boolean;
  onClose: () => void;
  onSave: (payload: ProfilePayload) => Promise<void>;
}

export function ProfileModal({
  title,
  subtitle,
  initial,
  ranks,
  phoneEditable = false,
  onClose,
  onSave,
}: Props) {
  const [nickname, setNickname] = useState(initial.nickname);
  const [gender, setGender] = useState(initial.gender || 'male');
  const [phone, setPhone] = useState(initial.phone || '');
  const [wechat, setWechat] = useState(initial.wechat || '');
  const [city, setCity] = useState(initial.city || '');
  const [joinedAt, setJoinedAt] = useState((initial.joined_at || '').slice(0, 10));
  const [rank, setRank] = useState(initial.rank || '');
  const [note, setNote] = useState(initial.note || '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (!nickname.trim()) {
      setError('请填写昵称');
      return;
    }
    if (!joinedAt) {
      setError('请选择加入日期');
      return;
    }
    if (joinedAt > TODAY) {
      setError('加入日期不能晚于今天');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        nickname: nickname.trim(),
        gender,
        phone: phone.trim(),
        wechat: wechat.trim(),
        city: city.trim(),
        joined_at: joinedAt,
        rank,
        note: note.trim(),
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="overlay" onClick={onClose}>
      <form
        className="invite-panel profile-modal"
        onClick={(event) => event.stopPropagation()}
        onSubmit={submit}
      >
        <div className="drawer-head">
          <div>
            <div className="drawer-name">{title}</div>
            {subtitle && <div className="drawer-sub">{subtitle}</div>}
          </div>
          <button className="icon-btn" type="button" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </div>

        <div className="profile-grid">
          <label className="field">
            <span>昵称</span>
            <input
              value={nickname}
              onChange={(event) => setNickname(event.target.value)}
              maxLength={40}
              required
            />
          </label>
          <label className="field">
            <span>性别</span>
            <select value={gender} onChange={(event) => setGender(event.target.value)}>
              <option value="male">男</option>
              <option value="female">女</option>
            </select>
          </label>
        </div>

        <label className="field">
          <span>手机号{phoneEditable ? '' : '（不可自己修改）'}</span>
          <input
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            inputMode="tel"
            disabled={!phoneEditable}
            required
          />
        </label>

        <div className="profile-grid">
          <label className="field">
            <span>微信号</span>
            <input value={wechat} onChange={(event) => setWechat(event.target.value)} maxLength={80} />
          </label>
          <label className="field">
            <span>城市</span>
            <input value={city} onChange={(event) => setCity(event.target.value)} maxLength={80} />
          </label>
        </div>

        <div className="profile-grid">
          <label className="field">
            <span>加入日期</span>
            <input
              type="date"
              value={joinedAt}
              max={TODAY}
              onChange={(event) => setJoinedAt(event.target.value)}
              required
            />
          </label>
          <label className="field">
            <span>职级</span>
            <select value={rank} onChange={(event) => setRank(event.target.value)} required>
              {ranks.map((item) => (
                <option value={item.id} key={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="field">
          <span>备注（仅本人和管理员可见）</span>
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={2000}
            rows={3}
          />
        </label>

        {error && <div className="form-error">{error}</div>}
        <div className="profile-actions">
          <button className="btn btn-ghost" type="button" onClick={onClose}>
            取消
          </button>
          <button className="btn btn-primary" type="submit" disabled={saving}>
            {saving ? '保存中…' : '保存'}
          </button>
        </div>
      </form>
    </div>
  );
}
