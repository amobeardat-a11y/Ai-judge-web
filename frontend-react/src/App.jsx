import React from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { AuthProvider } from './AuthContext';
import { ThemeProvider } from './ThemeContext';
import Navbar from './components/Navbar';
import HomePage from './pages/HomePage';
import ProblemsPage from './pages/ProblemsPage';
import ProblemPage from './pages/ProblemPage';
import SubmissionsPage from './pages/SubmissionsPage';
import ContestsPage from './pages/ContestsPage';
import ContestDetailPage from './pages/ContestDetailPage';
import { LoginPage, RegisterPage } from './pages/AuthPages';
import AdminProblemsPage from './pages/AdminProblemsPage';
import AdminUsersPage from './pages/AdminUsersPage';
import AdminContestsPage from './pages/AdminContestsPage';
import AdminBlogsPage from './pages/AdminBlogsPage';
import UsersPage from './pages/UsersPage';
import AboutPage from './pages/AboutPage';
import FAQPage from './pages/FAQPage';
import ApiGuidePage from './pages/ApiGuidePage';
import ChatBotPage from './pages/ChatBotPage';

function Footer() {
  return (
    <footer>
      <span>
        proudly powered by <a href="#"><b>FastAPI</b></a> |
        follow us on <a href="#"><b>Github</b></a> and <a href="#"><b>Facebook</b></a>
      </span>
    </footer>
  );
}

function AppLayout() {
  const location = useLocation();

  return (
    <>
      <Navbar />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/problems" element={<ProblemsPage />} />
        <Route path="/problem/:code" element={<ProblemPage />} />
        <Route path="/problem/:code/rank" element={<ProblemPage />} />
        <Route path="/problems/:code" element={<ProblemPage />} />
        <Route path="/problems/:code/rank" element={<ProblemPage />} />
        <Route path="/submissions" element={<SubmissionsPage />} />
        <Route path="/contests" element={<ContestsPage />} />
        <Route path="/chatbot" element={<ChatBotPage />} />
        <Route path="/contests/:id" element={<ContestDetailPage />} />
        <Route path="/contest/:id" element={<ContestDetailPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/admin" element={<AdminProblemsPage />} />
        <Route path="/admin/problems" element={<AdminProblemsPage />} />
        <Route path="/admin/users" element={<AdminUsersPage />} />
        <Route path="/admin/contests" element={<AdminContestsPage />} />
        <Route path="/admin/blogs" element={<AdminBlogsPage />} />
        <Route path="/users" element={<UsersPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/faq" element={<FAQPage />} />
        <Route path="/huong-dan-api" element={<ApiGuidePage />} />
        <Route path="*" element={
          <div id="page-container" style={{ textAlign: 'center', padding: 60 }}>
            <h1 style={{ fontSize: '4rem', color: 'var(--text-muted)', fontFamily: 'monospace' }}>404</h1>
            <p style={{ color: 'var(--text-secondary)', marginBottom: 16 }}>Trang này không tồn tại.</p>
            <a href="/" className="btn btn-primary">← Về trang chủ</a>
          </div>
        } />
      </Routes>
      <Footer />
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ThemeProvider>
          <AppLayout />
        </ThemeProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
