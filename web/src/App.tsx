import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AdminPage } from './app/AdminPage';
import { LoginPage } from './app/LoginPage';
import { RegisterPage } from './app/RegisterPage';
import { TreePage } from './app/TreePage';
import './App.css';

function App() {
  return (
    <BrowserRouter>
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
