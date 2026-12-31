import { useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AdminPage } from './app/AdminPage';
import { LoginPage } from './app/LoginPage';
import { RegisterPage } from './app/RegisterPage';
import { TreePage } from './app/TreePage';
import './App.css';

function OfflineBanner() {
  const [offline, setOffline] = useState(!navigator.onLine);

  useEffect(() => {
    const online = () => setOffline(false);
    const offlineHandler = () => setOffline(true);
    window.addEventListener('online', online);
    window.addEventListener('offline', offlineHandler);
    return () => {
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offlineHandler);
    };
  }, []);

  if (!offline) return null;
  return <div className="offline-banner">当前没有网络，已加载缓存页面；修改类操作需要联网。</div>;
}

function App() {
  return (
    <BrowserRouter>
      <OfflineBanner />
      <Routes>
        <Route path="/" element={<TreePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/i/:token" element={<RegisterPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="*" element={<TreePage />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
