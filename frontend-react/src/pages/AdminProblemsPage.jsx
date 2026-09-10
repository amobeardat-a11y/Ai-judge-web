import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { API } from '../api';

const CATEGORIES = [
  { value: 'classification', label: 'Classification (Phân loại)' },
  { value: 'regression', label: 'Regression (Hồi quy)' },
  { value: 'nlp', label: 'NLP (Xử lý ngôn ngữ)' },
  { value: 'cv', label: 'Computer Vision (Thị giác máy tính)' },
];

const METRICS_BY_TYPE = {
  classification: [
    { value: 'accuracy', label: 'Accuracy (Độ chính xác)' },
    { value: 'f1_macro', label: 'F1 Macro (Đa lớp cân bằng)' },
    { value: 'f1_binary', label: 'F1 Binary (Nhị phân)' },
    { value: 'auc_roc', label: 'AUC-ROC (Xác suất nhị phân)' },
  ],
  regression: [
    { value: 'rmse', label: 'RMSE (Căn bậc hai sai số bình phương)' },
    { value: 'mae', label: 'MAE (Sai số tuyệt đối trung bình)' },
  ],
  nlp: [
    { value: 'f1_macro', label: 'F1 Macro' },
    { value: 'accuracy', label: 'Accuracy' },
  ],
  cv: [
    { value: 'accuracy', label: 'Accuracy' },
    { value: 'f1_macro', label: 'F1 Macro' },
  ],
};

export default function AdminProblemsPage() {
  const { user, token } = useAuth();
  const [problems, setProblems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);

  // Form Fields - Step 1: Info
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [problemType, setProblemType] = useState('classification');
  const [metric, setMetric] = useState('accuracy');
  const [publicRatio, setPublicRatio] = useState(0.3);
  const [maxSubs, setMaxSubs] = useState(10);
  const [description, setDescription] = useState('');
  const [descTab, setDescTab] = useState('edit');

  // Form Fields - Step 2: Data
  const [uploadMode, setUploadMode] = useState('auto'); // 'auto' | 'manual'
  
  // Auto-split fields
  const [datasetFile, setDatasetFile] = useState(null);
  const [inspecting, setInspecting] = useState(false);
  const [inspectData, setInspectData] = useState(null);
  const [targetCol, setTargetCol] = useState('');
  const [trainRatio, setTrainRatio] = useState(0.8);
  const [randomSeed, setRandomSeed] = useState(42);

  // Manual fields
  const [trainFile, setTrainFile] = useState(null);
  const [testFile, setTestFile] = useState(null);
  const [answerFile, setAnswerFile] = useState(null);
  const [sampleSubFile, setSampleSubFile] = useState(null);

  // Load problem list
  const loadProblems = async () => {
    if (!token) return;
    setLoading(true);
    try {
      const data = await API.getAdminProblems(token);
      setProblems(data);
      // Auto suggest next code
      if (!code && data && data.length > 0) {
        const codes = data.map(p => {
          const m = p.code.match(/AI-(\d+)/);
          return m ? parseInt(m[1]) : 0;
        });
        const maxCode = Math.max(...codes, 0);
        setCode(`AI-${String(maxCode + 1).padStart(3, '0')}`);
      } else if (!code) {
        setCode('AI-001');
      }
    } catch (err) {
      setErrorMsg(err.message || 'Không thể tải danh sách bài tập');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProblems();
  }, [token]);

  // Handle Type Change
  const handleTypeChange = (newType) => {
    setProblemType(newType);
    const availableMetrics = METRICS_BY_TYPE[newType] || METRICS_BY_TYPE.classification;
    setMetric(availableMetrics[0].value);
  };

  // Handle CSV file inspection
  const handleDatasetFileSelect = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setDatasetFile(file);
    setInspecting(true);
    setErrorMsg('');

    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await API.inspectCsv(fd, token);
      setInspectData(res);
      setTargetCol(res.suggested_target || res.columns[res.columns.length - 1]);
    } catch (err) {
      setErrorMsg('Không thể kiểm tra file CSV: ' + err.message);
      setInspectData(null);
    } finally {
      setInspecting(false);
    }
  };

  // Toggle problem active state
  const handleToggleActive = async (pCode) => {
    try {
      const res = await API.toggleProblemActive(pCode, token);
      setProblems(prev => prev.map(p => p.code === pCode ? { ...p, is_active: res.is_active } : p));
      setSuccessMsg(`Đã ${res.is_active ? 'mở' : 'ẩn'} bài tập ${pCode}`);
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err) {
      setErrorMsg(err.message);
      setTimeout(() => setErrorMsg(''), 3000);
    }
  };

  // Submit new problem
  const handleSubmitProblem = async () => {
    setSubmitting(true);
    setErrorMsg('');
    try {
      const fd = new FormData();
      fd.append('code', code);
      fd.append('name', name);
      fd.append('description', description);
      fd.append('problem_type', problemType);
      fd.append('metric', metric);
      fd.append('public_ratio', publicRatio);
      fd.append('max_submissions_per_day', maxSubs);

      if (uploadMode === 'auto') {
        if (!datasetFile) throw new Error('Vui lòng chọn file CSV dataset');
        if (!targetCol) throw new Error('Vui lòng chọn cột mục tiêu (target column)');
        fd.append('target_col', targetCol);
        fd.append('train_ratio', trainRatio);
        fd.append('random_seed', randomSeed);
        fd.append('dataset_file', datasetFile);
        await API.createProblemAutoSplit(fd, token);
      } else {
        if (!trainFile || !testFile || !answerFile) {
          throw new Error('Vui lòng tải lên đủ cả 3 file: train.csv, X_test.csv và y_answer.csv');
        }
        fd.append('train_file', trainFile);
        fd.append('test_file', testFile);
        fd.append('answer_file', answerFile);
        if (sampleSubFile) fd.append('sample_sub_file', sampleSubFile);
        await API.createProblemManual(fd, token);
      }

      setSuccessMsg(`Tạo bài tập ${code} thành công và đã xuất bản!`);
      setIsModalOpen(false);
      resetForm();
      await loadProblems();
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setStep(1);
    setName('');
    setDescription('');
    setDatasetFile(null);
    setInspectData(null);
    setTargetCol('');
    setTrainFile(null);
    setTestFile(null);
    setAnswerFile(null);
    setSampleSubFile(null);
  };

  // If not logged in or not admin
  if (!user || !user.is_admin) {
    return (
      <div id="page-container" style={{ padding: '60px 20px', textAlign: 'center' }}>
        <div className="sidebox" style={{ maxWidth: 500, margin: '0 auto', padding: 30 }}>
          <h2 style={{ color: '#ff4444', marginBottom: 12 }}>Truy cập bị từ chối (403)</h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: 20 }}>
            Khu vực này chỉ dành riêng cho Quản trị viên (Admin). Bạn không có quyền truy cập.
          </p>
          <Link to="/" className="btn btn-primary">← Về trang chủ</Link>
        </div>
      </div>
    );
  }

  const filteredProblems = problems.filter(p =>
    p.code.toLowerCase().includes(search.toLowerCase()) ||
    p.name.toLowerCase().includes(search.toLowerCase())
  );

  const activeCount = problems.filter(p => p.is_active).length;
  const totalSubmissions = problems.reduce((acc, p) => acc + (p.submission_count || 0), 0);

  return (
    <div id="page-container">
      {/* Navigation Tabs for Admin */}
      <div style={{ display: 'flex', gap: 10, borderBottom: '2px solid var(--border-secondary)', marginBottom: 20 }}>
        <Link
          to="/admin/problems"
          style={{
            padding: '8px 18px',
            fontSize: '0.92rem',
            fontWeight: 700,
            textDecoration: 'none',
            color: '#00cc66',
            borderBottom: '2px solid #00cc66',
            marginBottom: -2,
            background: 'rgba(0, 204, 102, 0.08)',
            borderTopLeftRadius: 4,
            borderTopRightRadius: 4
          }}
        >
          📝 Quản trị Bài tập & Datasets
        </Link>
        <Link
          to="/admin/users"
          style={{
            padding: '8px 18px',
            fontSize: '0.92rem',
            fontWeight: 600,
            textDecoration: 'none',
            color: 'var(--text-secondary)',
            borderBottom: '2px solid transparent',
            marginBottom: -2
          }}
        >
          👥 Quản lý Người dùng & Cấp tài khoản
        </Link>
      </div>

      {/* Top Banner */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 20,
        flexWrap: 'wrap',
        gap: 12
      }}>
        <div>
          <h1 style={{ fontSize: '1.4rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>⚙️</span> Quản Trị Bài Tập & Dataset
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            Tạo bài tập mới, tự động tách bộ dữ liệu CSV và quản lý trạng thái thi đấu.
          </p>
        </div>
        <button
          className="btn btn-primary"
          style={{ padding: '8px 16px', fontWeight: 600, fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: 6 }}
          onClick={() => { resetForm(); setIsModalOpen(true); }}
        >
          <span style={{ fontSize: '1.1rem' }}>+</span> Tạo bài tập mới
        </button>
      </div>

      {/* Messages */}
      {successMsg && (
        <div style={{
          padding: '10px 16px',
          borderRadius: 4,
          background: 'rgba(0, 204, 102, 0.15)',
          border: '1px solid #00cc66',
          color: '#00cc66',
          marginBottom: 16,
          fontWeight: 600,
          fontSize: '0.9rem'
        }}>
          ✓ {successMsg}
        </div>
      )}
      {errorMsg && (
        <div style={{
          padding: '10px 16px',
          borderRadius: 4,
          background: 'rgba(255, 68, 68, 0.15)',
          border: '1px solid #ff4444',
          color: '#ff4444',
          marginBottom: 16,
          fontWeight: 600,
          fontSize: '0.9rem'
        }}>
          ✕ {errorMsg}
        </div>
      )}

      {/* Quick Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginBottom: 20 }}>
        <div className="sidebox" style={{ padding: '12px 16px' }}>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Tổng số bài tập</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 700, color: 'var(--text-primary)', fontFamily: 'monospace' }}>{problems.length}</div>
        </div>
        <div className="sidebox" style={{ padding: '12px 16px' }}>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Đang mở (Active)</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 700, color: '#00cc66', fontFamily: 'monospace' }}>{activeCount}</div>
        </div>
        <div className="sidebox" style={{ padding: '12px 16px' }}>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Đang ẩn (Inactive)</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 700, color: '#ffaa00', fontFamily: 'monospace' }}>{problems.length - activeCount}</div>
        </div>
        <div className="sidebox" style={{ padding: '12px 16px' }}>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Tổng lượt nộp bài</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 700, color: '#5b9bd5', fontFamily: 'monospace' }}>{totalSubmissions}</div>
        </div>
      </div>

      {/* Problems Table Box */}
      <div className="sidebox">
        <div style={{
          padding: '10px 16px',
          borderBottom: '1px solid var(--border-secondary)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 10,
          background: 'var(--bg-table-header)'
        }}>
          <h3 style={{ margin: 0, fontSize: '0.95rem' }}>Danh sách bài tập trong hệ thống</h3>
          <input
            type="text"
            placeholder="Tìm theo mã hoặc tên bài..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{
              padding: '4px 10px',
              borderRadius: 3,
              border: '1px solid var(--border-primary)',
              background: 'var(--bg-input)',
              color: 'var(--text-primary)',
              fontSize: '0.85rem',
              width: 240
            }}
          />
        </div>

        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>Đang tải danh sách bài tập...</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="table striped" style={{ width: '100%', fontSize: '0.85rem' }}>
              <thead>
                <tr>
                  <th style={{ width: 90 }}>Mã bài</th>
                  <th>Tên bài tập</th>
                  <th style={{ width: 110 }}>Thể loại</th>
                  <th style={{ width: 100 }}>Metric</th>
                  <th style={{ width: 90, textAlign: 'center' }}>Lượt nộp</th>
                  <th style={{ width: 110, textAlign: 'center' }}>Trạng thái</th>
                  <th style={{ width: 160, textAlign: 'right' }}>Hành động</th>
                </tr>
              </thead>
              <tbody>
                {filteredProblems.map(p => (
                  <tr key={p.code}>
                    <td style={{ fontFamily: 'monospace', fontWeight: 700, color: '#5b9bd5' }}>
                      <Link to={`/problem/${p.code}`}>{p.code}</Link>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{p.name}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 2 }}>
                        Tỷ lệ Public: {(p.public_ratio * 100).toFixed(0)}% · Giới hạn: {p.max_submissions_per_day} lần/ngày
                      </div>
                    </td>
                    <td>
                      <span style={{
                        fontSize: '0.72rem',
                        padding: '2px 6px',
                        borderRadius: 3,
                        background: 'rgba(255,255,255,0.06)',
                        border: '1px solid var(--border-primary)'
                      }}>
                        {p.problem_type}
                      </span>
                    </td>
                    <td style={{ fontFamily: 'monospace', color: '#ffaa00' }}>{p.metric}</td>
                    <td style={{ textAlign: 'center', fontFamily: 'monospace' }}>{p.submission_count}</td>
                    <td style={{ textAlign: 'center' }}>
                      <button
                        onClick={() => handleToggleActive(p.code)}
                        style={{
                          cursor: 'pointer',
                          padding: '2px 8px',
                          borderRadius: 12,
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          border: 'none',
                          background: p.is_active ? 'rgba(0, 204, 102, 0.2)' : 'rgba(255, 68, 68, 0.2)',
                          color: p.is_active ? '#00cc66' : '#ff4444',
                          transition: 'all 0.2s ease'
                        }}
                        title="Bấm để bật/tắt hiển thị với thí sinh"
                      >
                        {p.is_active ? '● Đang mở' : '○ Đã ẩn'}
                      </button>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                        <a
                          href={`${API.base}/api/admin/problems/${p.code}/export-dataset`}
                          headers={{ Authorization: `Bearer ${token}` }}
                          className="btn"
                          style={{ padding: '3px 8px', fontSize: '0.75rem' }}
                          title="Tải trọn bộ file ZIP dataset"
                        >
                          📥 Tải ZIP
                        </a>
                        <Link
                          to={`/problem/${p.code}`}
                          className="btn btn-primary"
                          style={{ padding: '3px 8px', fontSize: '0.75rem' }}
                        >
                          Xem bài
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ===== 3-STEP WIZARD MODAL ===== */}
      {isModalOpen && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0, 0, 0, 0.75)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: 20
        }}>
          <div style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-primary)',
            borderRadius: 6,
            width: '100%',
            maxWidth: 780,
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: '0 10px 30px rgba(0,0,0,0.5)'
          }}>
            {/* Modal Header */}
            <div style={{
              padding: '14px 20px',
              borderBottom: '1px solid var(--border-secondary)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: 'var(--bg-table-header)'
            }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.1rem', color: 'var(--text-primary)' }}>
                  Thêm Bài Tập Mới & Xử Lý Dataset
                </h2>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 2 }}>
                  Bước {step}/3: {step === 1 ? 'Thông tin bài toán & Metric' : step === 2 ? 'Tải lên & Tự động tách Dataset' : 'Kiểm tra & Xuất bản'}
                </div>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '1.2rem', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            {/* Step Indicator Bar */}
            <div style={{ display: 'flex', borderBottom: '1px solid var(--border-secondary)', background: 'var(--bg-primary)' }}>
              {[
                { s: 1, label: '1. Thông tin bài toán' },
                { s: 2, label: '2. Nạp & Tách Dataset' },
                { s: 3, label: '3. Kiểm tra & Xuất bản' },
              ].map(item => (
                <div
                  key={item.s}
                  style={{
                    flex: 1,
                    textAlign: 'center',
                    padding: '8px 10px',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    color: step === item.s ? '#5b9bd5' : step > item.s ? '#00cc66' : 'var(--text-muted)',
                    borderBottom: step === item.s ? '2px solid #5b9bd5' : 'none',
                    background: step === item.s ? 'rgba(91, 155, 213, 0.08)' : 'transparent'
                  }}
                >
                  {step > item.s ? '✓ ' : ''}{item.label}
                </div>
              ))}
            </div>

            {/* Modal Body */}
            <div style={{ padding: 20, overflowY: 'auto', flex: 1 }}>
              {/* STEP 1: INFO */}
              {step === 1 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: 12 }}>
                    <div>
                      <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 4 }}>
                        Mã bài tập *
                      </label>
                      <input
                        type="text"
                        value={code}
                        onChange={e => setCode(e.target.value.toUpperCase())}
                        placeholder="AI-007"
                        style={{
                          width: '100%',
                          padding: '6px 10px',
                          background: 'var(--bg-input)',
                          border: '1px solid var(--border-primary)',
                          borderRadius: 3,
                          color: 'var(--text-primary)',
                          fontFamily: 'monospace',
                          fontWeight: 700
                        }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 4 }}>
                        Tên bài tập *
                      </label>
                      <input
                        type="text"
                        value={name}
                        onChange={e => setName(e.target.value)}
                        placeholder="VD: Dự đoán nguy cơ đột quỵ não (Stroke Prediction)"
                        style={{
                          width: '100%',
                          padding: '6px 10px',
                          background: 'var(--bg-input)',
                          border: '1px solid var(--border-primary)',
                          borderRadius: 3,
                          color: 'var(--text-primary)'
                        }}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <div>
                      <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 4 }}>
                        Thể loại bài toán
                      </label>
                      <select
                        value={problemType}
                        onChange={e => handleTypeChange(e.target.value)}
                        style={{
                          width: '100%',
                          padding: '6px 10px',
                          background: 'var(--bg-input)',
                          border: '1px solid var(--border-primary)',
                          borderRadius: 3,
                          color: 'var(--text-primary)'
                        }}
                      >
                        {CATEGORIES.map(c => (
                          <option key={c.value} value={c.value}>{c.label}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 4 }}>
                        Metric chấm điểm
                      </label>
                      <select
                        value={metric}
                        onChange={e => setMetric(e.target.value)}
                        style={{
                          width: '100%',
                          padding: '6px 10px',
                          background: 'var(--bg-input)',
                          border: '1px solid var(--border-primary)',
                          borderRadius: 3,
                          color: 'var(--text-primary)',
                          fontFamily: 'monospace'
                        }}
                      >
                        {(METRICS_BY_TYPE[problemType] || []).map(m => (
                          <option key={m.value} value={m.value}>{m.label}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <div>
                      <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 4 }}>
                        Tỷ lệ Public Test ({Math.round(publicRatio * 100)}% Public / {Math.round((1 - publicRatio) * 100)}% Private)
                      </label>
                      <input
                        type="range"
                        min="0.1"
                        max="0.5"
                        step="0.05"
                        value={publicRatio}
                        onChange={e => setPublicRatio(parseFloat(e.target.value))}
                        style={{ width: '100%' }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 4 }}>
                        Giới hạn lượt nộp / ngày
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="50"
                        value={maxSubs}
                        onChange={e => setMaxSubs(parseInt(e.target.value) || 10)}
                        style={{
                          width: '100%',
                          padding: '6px 10px',
                          background: 'var(--bg-input)',
                          border: '1px solid var(--border-primary)',
                          borderRadius: 3,
                          color: 'var(--text-primary)'
                        }}
                      />
                    </div>
                  </div>

                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                      <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                        Mô tả bài toán (Hỗ trợ Markdown)
                      </label>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button
                          type="button"
                          className={`btn ${descTab === 'edit' ? 'btn-primary' : ''}`}
                          style={{ padding: '2px 8px', fontSize: '0.72rem' }}
                          onClick={() => setDescTab('edit')}
                        >
                          Soạn thảo
                        </button>
                        <button
                          type="button"
                          className={`btn ${descTab === 'preview' ? 'btn-primary' : ''}`}
                          style={{ padding: '2px 8px', fontSize: '0.72rem' }}
                          onClick={() => setDescTab('preview')}
                        >
                          Xem trước
                        </button>
                      </div>
                    </div>
                    {descTab === 'edit' ? (
                      <textarea
                        rows={6}
                        value={description}
                        onChange={e => setDescription(e.target.value)}
                        placeholder="Mô tả bối cảnh bài toán, ý nghĩa dữ liệu và nhiệm vụ của thí sinh..."
                        style={{
                          width: '100%',
                          padding: 10,
                          background: 'var(--bg-input)',
                          border: '1px solid var(--border-primary)',
                          borderRadius: 3,
                          color: 'var(--text-primary)',
                          fontFamily: 'inherit',
                          fontSize: '0.85rem'
                        }}
                      />
                    ) : (
                      <div style={{
                        padding: 12,
                        minHeight: 120,
                        background: 'var(--bg-primary)',
                        border: '1px solid var(--border-primary)',
                        borderRadius: 3,
                        fontSize: '0.85rem',
                        whiteSpace: 'pre-wrap'
                      }}>
                        {description || <span style={{ color: 'var(--text-muted)' }}>Chưa có nội dung mô tả.</span>}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* STEP 2: DATASET UPLOAD */}
              {step === 2 && (
                <div>
                  {/* Mode Selector */}
                  <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
                    <button
                      type="button"
                      onClick={() => setUploadMode('auto')}
                      className={`btn ${uploadMode === 'auto' ? 'btn-primary' : ''}`}
                      style={{ flex: 1, padding: '8px 12px', fontSize: '0.85rem', fontWeight: 600 }}
                    >
                      ⚡ Tự động tách từ 1 file CSV (Khuyên dùng)
                    </button>
                    <button
                      type="button"
                      onClick={() => setUploadMode('manual')}
                      className={`btn ${uploadMode === 'manual' ? 'btn-primary' : ''}`}
                      style={{ flex: 1, padding: '8px 12px', fontSize: '0.85rem', fontWeight: 600 }}
                    >
                      📁 Upload thủ công 3 file
                    </button>
                  </div>

                  {uploadMode === 'auto' ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                      <div style={{
                        border: '2px dashed var(--border-primary)',
                        borderRadius: 6,
                        padding: '24px 16px',
                        textAlign: 'center',
                        background: 'rgba(255,255,255,0.02)'
                      }}>
                        <input
                          type="file"
                          id="dataset-file-input"
                          accept=".csv,.txt"
                          onChange={handleDatasetFileSelect}
                          style={{ display: 'none' }}
                        />
                        <label
                          htmlFor="dataset-file-input"
                          className="btn btn-primary"
                          style={{ cursor: 'pointer', display: 'inline-block', padding: '8px 18px', fontWeight: 600 }}
                        >
                          {datasetFile ? 'Đổi file CSV khác' : 'Chọn file CSV Dataset (.csv)'}
                        </label>
                        {datasetFile && (
                          <div style={{ marginTop: 10, fontSize: '0.85rem', color: '#00cc66', fontWeight: 600 }}>
                            ✓ Đã chọn: {datasetFile.name} ({(datasetFile.size / 1024).toFixed(1)} KB)
                          </div>
                        )}
                        {inspecting && (
                          <div style={{ marginTop: 8, fontSize: '0.8rem', color: '#5b9bd5' }}>
                            Đang phân tích cấu trúc dữ liệu...
                          </div>
                        )}
                      </div>

                      {inspectData && (
                        <div style={{ background: 'var(--bg-primary)', border: '1px solid var(--border-primary)', borderRadius: 4, padding: 14 }}>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
                            <div>
                              <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 4 }}>
                                Cột nhãn mục tiêu (Target Column) *
                              </label>
                              <select
                                value={targetCol}
                                onChange={e => setTargetCol(e.target.value)}
                                style={{
                                  width: '100%',
                                  padding: '6px 10px',
                                  background: 'var(--bg-input)',
                                  border: '1px solid #5b9bd5',
                                  borderRadius: 3,
                                  color: 'var(--text-primary)',
                                  fontFamily: 'monospace',
                                  fontWeight: 700
                                }}
                              >
                                {inspectData.columns.map(col => (
                                  <option key={col} value={col}>
                                    {col} ({inspectData.dtypes[col] || 'object'})
                                  </option>
                                ))}
                              </select>
                              <div style={{ fontSize: '0.72rem', color: '#00cc66', marginTop: 3 }}>
                                Hệ thống tự động gợi ý: {inspectData.suggested_target}
                              </div>
                            </div>

                            <div>
                              <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 4 }}>
                                Tỷ lệ Train / Test split ({Math.round(trainRatio * 100)}% Train / {Math.round((1 - trainRatio) * 100)}% Test)
                              </label>
                              <input
                                type="range"
                                min="0.5"
                                max="0.9"
                                step="0.05"
                                value={trainRatio}
                                onChange={e => setTrainRatio(parseFloat(e.target.value))}
                                style={{ width: '100%' }}
                              />
                              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 3 }}>
                                Ước tính: ~{Math.round(inspectData.row_count * trainRatio)} dòng train / ~{Math.round(inspectData.row_count * (1 - trainRatio))} dòng test
                              </div>
                            </div>
                          </div>

                          {/* 5-row preview */}
                          <div>
                            <div style={{ fontSize: '0.78rem', fontWeight: 600, marginBottom: 6, color: 'var(--text-secondary)' }}>
                              Xem trước 5 dòng dữ liệu mẫu (Kaggle Preview):
                            </div>
                            <div style={{ overflowX: 'auto', border: '1px solid var(--border-secondary)', borderRadius: 3 }}>
                              <table className="table" style={{ width: '100%', fontSize: '0.75rem', fontFamily: 'monospace' }}>
                                <thead>
                                  <tr style={{ background: 'var(--bg-table-header)' }}>
                                    <th style={{ width: 30 }}>#</th>
                                    {inspectData.columns.map(col => (
                                      <th key={col} style={{ color: col === targetCol ? '#00cc66' : undefined }}>
                                        {col}
                                        {col === targetCol && <span style={{ marginLeft: 4, background: '#00cc66', color: '#000', padding: '1px 3px', borderRadius: 2, fontSize: '0.65rem' }}>TARGET</span>}
                                      </th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody>
                                  {inspectData.preview.map((row, idx) => (
                                    <tr key={idx}>
                                      <td style={{ color: 'var(--text-muted)' }}>{idx}</td>
                                      {inspectData.columns.map(col => (
                                        <td key={col} style={{ fontWeight: col === targetCol ? 700 : 400, color: col === targetCol ? '#00cc66' : undefined }}>
                                          {String(row[col])}
                                        </td>
                                      ))}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    /* Manual Mode */
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      <div style={{ background: 'var(--bg-primary)', padding: 12, borderRadius: 4, border: '1px solid var(--border-primary)' }}>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 4 }}>
                          1. File train.csv * (Có đầy đủ features và nhãn để thí sinh tải về)
                        </label>
                        <input type="file" accept=".csv" onChange={e => setTrainFile(e.target.files[0])} />
                      </div>

                      <div style={{ background: 'var(--bg-primary)', padding: 12, borderRadius: 4, border: '1px solid var(--border-primary)' }}>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 4 }}>
                          2. File X_test.csv * (Chỉ có features, KHÔNG CÓ nhãn để thí sinh dự đoán)
                        </label>
                        <input type="file" accept=".csv" onChange={e => setTestFile(e.target.files[0])} />
                      </div>

                      <div style={{ background: 'var(--bg-primary)', padding: 12, borderRadius: 4, border: '1px solid var(--border-primary)' }}>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 4 }}>
                          3. File y_answer.csv * (Đáp án ẩn chuẩn dùng để chấm điểm trên server)
                        </label>
                        <input type="file" accept=".csv" onChange={e => setAnswerFile(e.target.files[0])} />
                      </div>

                      <div style={{ background: 'var(--bg-primary)', padding: 12, borderRadius: 4, border: '1px solid var(--border-primary)' }}>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 4 }}>
                          4. File sample_submission.csv (Tùy chọn - nếu để trống hệ thống tự sinh)
                        </label>
                        <input type="file" accept=".csv" onChange={e => setSampleSubFile(e.target.files[0])} />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* STEP 3: PRE-FLIGHT VERIFICATION & PUBLISH */}
              {step === 3 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div style={{
                    padding: '14px 18px',
                    borderRadius: 4,
                    background: 'rgba(91, 155, 213, 0.1)',
                    border: '1px solid #5b9bd5'
                  }}>
                    <h4 style={{ margin: '0 0 10px', color: '#5b9bd5', fontSize: '0.95rem' }}>
                      📋 Kiểm tra tổng kết trước khi xuất bản
                    </h4>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: '0.82rem' }}>
                      <div><strong>Mã bài tập:</strong> <span style={{ fontFamily: 'monospace', color: '#5b9bd5' }}>{code}</span></div>
                      <div><strong>Tên bài tập:</strong> {name}</div>
                      <div><strong>Thể loại:</strong> {problemType}</div>
                      <div><strong>Metric:</strong> <span style={{ fontFamily: 'monospace', color: '#ffaa00' }}>{metric}</span></div>
                      <div><strong>Tỷ lệ Public / Private:</strong> {Math.round(publicRatio * 100)}% / {Math.round((1 - publicRatio) * 100)}%</div>
                      <div><strong>Giới hạn nộp:</strong> {maxSubs} lần/ngày</div>
                      <div><strong>Chế độ dữ liệu:</strong> {uploadMode === 'auto' ? '⚡ Tự động tách CSV' : '📁 Thủ công'}</div>
                      {uploadMode === 'auto' && (
                        <div><strong>Cột mục tiêu:</strong> <span style={{ color: '#00cc66', fontWeight: 700 }}>{targetCol}</span></div>
                      )}
                    </div>
                  </div>

                  <div className="sidebox" style={{ padding: 14 }}>
                    <h5 style={{ margin: '0 0 8px', fontSize: '0.85rem' }}>Các file sẽ được tạo trên Server:</h5>
                    <ul style={{ margin: 0, paddingLeft: 20, fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                      <li><code>backend/datasets/{code}/train.csv</code>: File huấn luyện cho thí sinh tải về.</li>
                      <li><code>backend/datasets/{code}/X_test.csv</code>: File kiểm thử đầu vào không chứa đáp án.</li>
                      <li><code>backend/datasets/{code}/y_answer.csv</code>: Đáp án ẩn bảo mật để tính điểm {metric}.</li>
                      <li><code>backend/datasets/{code}/sample_submission.csv</code>: File mẫu định dạng nộp bài.</li>
                    </ul>
                  </div>

                  <div style={{
                    padding: '10px 14px',
                    borderRadius: 4,
                    background: 'rgba(0, 204, 102, 0.1)',
                    border: '1px solid #00cc66',
                    fontSize: '0.85rem',
                    color: '#00cc66'
                  }}>
                    ✓ Sau khi bấm Xuất bản, bài tập sẽ hiển thị ngay lập tức trên trang chủ và danh sách bài tập!
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div style={{
              padding: '12px 20px',
              borderTop: '1px solid var(--border-secondary)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: 'var(--bg-table-header)'
            }}>
              {step > 1 ? (
                <button
                  type="button"
                  className="btn"
                  onClick={() => setStep(s => s - 1)}
                  disabled={submitting}
                >
                  ← Quay lại
                </button>
              ) : <div />}

              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn"
                  onClick={() => setIsModalOpen(false)}
                  disabled={submitting}
                >
                  Hủy
                </button>

                {step < 3 ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      if (step === 1) {
                        if (!code.trim() || !name.trim()) {
                          alert('Vui lòng nhập Mã bài tập và Tên bài tập.');
                          return;
                        }
                      } else if (step === 2) {
                        if (uploadMode === 'auto' && (!datasetFile || !targetCol)) {
                          alert('Vui lòng chọn file CSV dataset và cột mục tiêu.');
                          return;
                        }
                        if (uploadMode === 'manual' && (!trainFile || !testFile || !answerFile)) {
                          alert('Vui lòng tải lên đủ cả 3 file train, X_test và y_answer.');
                          return;
                        }
                      }
                      setStep(s => s + 1);
                    }}
                  >
                    Tiếp tục →
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ background: '#00cc66', borderColor: '#00cc66', fontWeight: 700 }}
                    onClick={handleSubmitProblem}
                    disabled={submitting}
                  >
                    {submitting ? 'Đang xử lý & Xuất bản...' : '🚀 Xác nhận & Xuất bản bài tập'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
