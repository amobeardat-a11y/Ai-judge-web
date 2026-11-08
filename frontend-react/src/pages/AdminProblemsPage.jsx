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
    { value: 'custom_python', label: 'Custom Python Code (Metric tự viết)' },
  ],
  regression: [
    { value: 'rmse', label: 'RMSE (Căn bậc hai sai số bình phương)' },
    { value: 'mae', label: 'MAE (Sai số tuyệt đối trung bình)' },
    { value: 'custom_python', label: 'Custom Python Code (Metric tự viết)' },
  ],
  nlp: [
    { value: 'f1_macro', label: 'F1 Macro' },
    { value: 'accuracy', label: 'Accuracy' },
    { value: 'bleu_1', label: 'BLEU-1 (Translation / Generation)' },
    { value: 'token_f1', label: 'Token F1 (QA / SQuAD)' },
    { value: 'wer', label: 'WER (Word Error Rate - Speech/Text)' },
    { value: 'cer', label: 'CER (Character Error Rate - OCR/ASR)' },
    { value: 'custom_python', label: 'Custom Python Code (Metric tự viết)' },
  ],
  cv: [
    { value: 'accuracy', label: 'Accuracy (Image Classification)' },
    { value: 'f1_macro', label: 'F1 Macro (Image Classification)' },
    { value: 'map50', label: 'mAP@0.5 (Object Detection)' },
    { value: 'box_iou', label: 'Box IoU (Object Detection)' },
    { value: 'dice', label: 'Dice Coefficient (Segmentation RLE)' },
    { value: 'rle_iou', label: 'RLE IoU / Jaccard (Segmentation)' },
    { value: 'custom_python', label: 'Custom Python Code (Metric tự viết)' },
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
  const [customMetricCode, setCustomMetricCode] = useState('');
  const [customHigherIsBetter, setCustomHigherIsBetter] = useState(true);
  const [publicRatio, setPublicRatio] = useState(0.3);
  const [maxSubs, setMaxSubs] = useState(10);
  const [description, setDescription] = useState('');
  const [descTab, setDescTab] = useState('edit');
  const [isPublic, setIsPublic] = useState(true);

  // Form Fields - Step 2: Data
  const [uploadMode, setUploadMode] = useState('auto'); // 'auto' | 'manual' | 'external'
  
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

  // External fields (Google Drive / Cloudflare R2 / Hugging Face / S3)
  const [trainUrl, setTrainUrl] = useState('');
  const [testUrl, setTestUrl] = useState('');
  const [externalAnswerFile, setExternalAnswerFile] = useState(null);
  const [externalSampleFile, setExternalSampleFile] = useState(null);

  // ===== Edit Problem Modal State =====
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editActiveTab, setEditActiveTab] = useState('config'); // 'config' | 'desc' | 'data'
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editCode, setEditCode] = useState('');
  const [editName, setEditName] = useState('');
  const [editProblemType, setEditProblemType] = useState('classification');
  const [editMetric, setEditMetric] = useState('accuracy');
  const [editThreshold, setEditThreshold] = useState(0.8);
  const [editMaxSubs, setEditMaxSubs] = useState(10);
  const [editPublicRatio, setEditPublicRatio] = useState(0.3);
  const [editIsPublic, setEditIsPublic] = useState(true);
  const [editIsActive, setEditIsActive] = useState(true);
  const [editDescription, setEditDescription] = useState('');
  const [editDescTab, setEditDescTab] = useState('edit');
  const [editCustomMetricCode, setEditCustomMetricCode] = useState('');
  const [editHigherIsBetter, setEditHigherIsBetter] = useState(true);
  const [editTrainUrl, setEditTrainUrl] = useState('');
  const [editTestUrl, setEditTestUrl] = useState('');
  const [editIsExternal, setEditIsExternal] = useState(false);
  const [editAnswerFile, setEditAnswerFile] = useState(null);
  const [editSampleFile, setEditSampleFile] = useState(null);
  const [editTrainFile, setEditTrainFile] = useState(null);
  const [editTestFile, setEditTestFile] = useState(null);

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

  // Toggle problem public / private mode
  const handleTogglePublic = async (pCode) => {
    try {
      const res = await API.toggleProblemPublic(pCode, token);
      setProblems(prev => prev.map(p => p.code === pCode ? { ...p, is_public: res.is_public } : p));
      setSuccessMsg(`Đã chuyển bài tập ${pCode} sang chế độ ${res.is_public ? 'Công khai (Public)' : 'Kỳ thi (Private)'}`);
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err) {
      setErrorMsg(err.message);
      setTimeout(() => setErrorMsg(''), 3000);
    }
  };

  // Open Edit Modal
  const handleOpenEdit = async (p) => {
    setErrorMsg('');
    setEditCode(p.code);
    setEditName(p.name || '');
    setEditProblemType(p.problem_type || 'classification');
    setEditMetric(p.metric || 'accuracy');
    setEditThreshold(p.ac_threshold !== undefined ? p.ac_threshold : 0.8);
    setEditMaxSubs(p.max_submissions_per_day || 10);
    setEditPublicRatio(p.public_ratio !== undefined ? p.public_ratio : 0.3);
    setEditIsPublic(p.is_public !== undefined ? p.is_public : true);
    setEditIsActive(p.is_active !== undefined ? p.is_active : true);
    setEditDescription(p.description || '');
    setEditCustomMetricCode(p.custom_metric_code || '');
    setEditHigherIsBetter(p.higher_is_better !== undefined ? p.higher_is_better : true);
    setEditTrainUrl(p.train_url || '');
    setEditTestUrl(p.test_url || '');
    setEditIsExternal(Boolean(p.is_external_dataset || p.train_url || p.test_url));
    setEditAnswerFile(null);
    setEditSampleFile(null);
    setEditTrainFile(null);
    setEditTestFile(null);
    setEditActiveTab('config');
    setEditDescTab('edit');
    setIsEditModalOpen(true);

    try {
      const full = await API.getProblem(p.code);
      if (full) {
        if (full.description) setEditDescription(full.description);
        if (full.custom_metric_code) setEditCustomMetricCode(full.custom_metric_code);
        if (full.higher_is_better !== undefined) setEditHigherIsBetter(full.higher_is_better);
        if (full.ac_threshold !== undefined) setEditThreshold(full.ac_threshold);
        if (full.public_ratio !== undefined) setEditPublicRatio(full.public_ratio);
      }
    } catch {
      // Use cached list values
    }
  };

  // Save Edit Problem
  const handleSaveEdit = async () => {
    if (!editName.trim()) {
      setErrorMsg('Tên bài tập không được để trống');
      return;
    }
    setEditSubmitting(true);
    setErrorMsg('');
    try {
      const fd = new FormData();
      fd.append('name', editName.trim());
      fd.append('description', editDescription.trim());
      fd.append('problem_type', editProblemType);
      fd.append('metric', editMetric);
      fd.append('ac_threshold', editThreshold);
      fd.append('max_submissions_per_day', editMaxSubs);
      fd.append('public_ratio', editPublicRatio);
      fd.append('is_public', editIsPublic);
      fd.append('is_active', editIsActive);
      fd.append('custom_metric_code', editCustomMetricCode.trim());
      fd.append('higher_is_better', editHigherIsBetter);
      fd.append('train_url', editTrainUrl.trim());
      fd.append('test_url', editTestUrl.trim());

      if (editAnswerFile) fd.append('answer_file', editAnswerFile);
      if (editSampleFile) fd.append('sample_sub_file', editSampleFile);
      if (editTrainFile) fd.append('train_file', editTrainFile);
      if (editTestFile) fd.append('test_file', editTestFile);

      await API.updateProblem(editCode, fd, token);
      setSuccessMsg(`Cập nhật bài tập ${editCode} thành công!`);
      setIsEditModalOpen(false);
      await loadProblems();
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      setErrorMsg(err.message || 'Lỗi khi cập nhật bài tập');
    } finally {
      setEditSubmitting(false);
    }
  };

  // Delete Problem
  const handleDeleteProblem = async (pCode) => {
    if (!window.confirm(`Bạn có chắc chắn muốn XÓA VĨNH VIỄN bài tập ${pCode}?\nThao tác này sẽ xóa toàn bộ bài nộp và liên kết kỳ thi liên quan!`)) {
      return;
    }
    try {
      const res = await API.deleteProblem(pCode, token);
      setSuccessMsg(res.message || `Đã xóa bài tập ${pCode}`);
      setProblems(prev => prev.filter(p => p.code !== pCode));
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      setErrorMsg(err.message || `Lỗi khi xóa bài tập ${pCode}`);
      setTimeout(() => setErrorMsg(''), 4000);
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
      if (metric === 'custom_python') {
        fd.append('custom_metric_code', customMetricCode.trim());
        fd.append('higher_is_better', customHigherIsBetter);
      }
      fd.append('public_ratio', publicRatio);
      fd.append('max_submissions_per_day', maxSubs);
      fd.append('is_public', isPublic);

      if (uploadMode === 'auto') {
        if (!datasetFile) throw new Error('Vui lòng chọn file CSV dataset');
        if (!targetCol) throw new Error('Vui lòng chọn cột mục tiêu (target column)');
        fd.append('target_col', targetCol);
        fd.append('train_ratio', trainRatio);
        fd.append('random_seed', randomSeed);
        fd.append('dataset_file', datasetFile);
        await API.createProblemAutoSplit(fd, token);
      } else if (uploadMode === 'manual') {
        if (!trainFile || !testFile || !answerFile) {
          throw new Error('Vui lòng tải lên đủ cả 3 file: train.csv, X_test.csv và y_answer.csv');
        }
        fd.append('train_file', trainFile);
        fd.append('test_file', testFile);
        fd.append('answer_file', answerFile);
        if (sampleSubFile) fd.append('sample_sub_file', sampleSubFile);
        await API.createProblemManual(fd, token);
      } else if (uploadMode === 'external') {
        if (!trainUrl.trim()) throw new Error('Vui lòng nhập đường link tải tập huấn luyện (Train Dataset URL)');
        if (!testUrl.trim()) throw new Error('Vui lòng nhập đường link tải tập kiểm thử (Test Dataset URL)');
        if (!externalAnswerFile) throw new Error('Vui lòng tải lên file đáp án ẩn y_answer.csv để máy chấm tính điểm');
        fd.append('train_url', trainUrl.trim());
        fd.append('test_url', testUrl.trim());
        fd.append('answer_file', externalAnswerFile);
        if (externalSampleFile) fd.append('sample_sub_file', externalSampleFile);
        await API.createProblemExternal(fd, token);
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
    setTrainUrl('');
    setTestUrl('');
    setExternalAnswerFile(null);
    setExternalSampleFile(null);
    setIsPublic(true);
    setCustomMetricCode('');
    setCustomHigherIsBetter(true);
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
          Quản trị Bài tập & Dataset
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
          Quản lý Người dùng
        </Link>
        <Link
          to="/admin/contests"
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
          Quản trị Kỳ thi
        </Link>
        <Link
          to="/admin/blogs"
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
          Bài viết & Thông báo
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
          <h1 style={{ fontSize: '1.4rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
            Quản Trị Bài Tập & Dataset
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            Tạo bài tập mới, tự động tách bộ dữ liệu CSV và quản lý trạng thái thi đấu.
          </p>
        </div>
        <button
          className="btn btn-primary"
          style={{ padding: '8px 16px', fontWeight: 600, fontSize: '0.9rem' }}
          onClick={() => { resetForm(); setIsModalOpen(true); }}
        >
          + Tạo bài tập mới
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
                  <th style={{ width: 75 }}>Mã</th>
                  <th>Tên bài tập & Thông số</th>
                  <th style={{ width: 120 }}>Thể loại</th>
                  <th style={{ width: 100 }}>Metric</th>
                  <th style={{ width: 90, textAlign: 'center' }}>Lượt nộp</th>
                  <th style={{ width: 130, textAlign: 'center' }}>Chế độ</th>
                  <th style={{ width: 110, textAlign: 'center' }}>Trạng thái</th>
                  <th style={{ width: 220, textAlign: 'right' }}>Hành động</th>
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
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 2, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span>Tỷ lệ Public: {(p.public_ratio * 100).toFixed(0)}% · Giới hạn: {p.max_submissions_per_day} lần/ngày</span>
                        {p.is_external_dataset && (
                          <span style={{
                            fontSize: '0.68rem',
                            padding: '1px 6px',
                            borderRadius: 3,
                            background: 'rgba(91, 155, 213, 0.15)',
                            color: '#5b9bd5',
                            border: '1px solid rgba(91, 155, 213, 0.35)',
                            fontWeight: 600
                          }}>
                            Dataset lớn (Link ngoài)
                          </span>
                        )}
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
                        type="button"
                        onClick={() => handleTogglePublic(p.code)}
                        style={{
                          cursor: 'pointer',
                          padding: '3px 10px',
                          borderRadius: 12,
                          fontSize: '0.74rem',
                          fontWeight: 600,
                          border: p.is_public ? '1px solid rgba(0, 204, 102, 0.4)' : '1px solid rgba(255, 170, 0, 0.4)',
                          background: p.is_public ? 'rgba(0, 204, 102, 0.12)' : 'rgba(255, 170, 0, 0.12)',
                          color: p.is_public ? '#00cc66' : '#ffaa00',
                          transition: 'all 0.2s ease',
                          whiteSpace: 'nowrap'
                        }}
                        title="Bấm để chuyển đổi Công khai (/problems) hoặc Private (chỉ dùng cho Contest)"
                      >
                        {p.is_public ? 'Công khai' : 'Private'}
                      </button>
                    </td>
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
                      <div style={{ display: 'flex', gap: 5, justifyContent: 'flex-end', alignItems: 'center' }}>
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(p)}
                          className="btn"
                          style={{
                            padding: '3px 8px',
                            fontSize: '0.74rem',
                            fontWeight: 600,
                            border: '1px solid var(--border-primary)',
                            color: 'var(--text-primary)'
                          }}
                          title="Chỉnh sửa thông tin bài tập"
                        >
                          Sửa
                        </button>
                        <a
                          href={`${API.base}/api/admin/problems/${p.code}/export-dataset?token=${encodeURIComponent(token || '')}`}
                          className="btn"
                          style={{ padding: '3px 7px', fontSize: '0.74rem' }}
                          title="Tải trọn bộ file ZIP dataset"
                        >
                          ZIP
                        </a>
                        <Link
                          to={`/problem/${p.code}`}
                          className="btn btn-primary"
                          style={{ padding: '3px 8px', fontSize: '0.74rem' }}
                        >
                          Xem
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleDeleteProblem(p.code)}
                          className="btn"
                          style={{
                            padding: '3px 7px',
                            fontSize: '0.74rem',
                            border: '1px solid rgba(255, 68, 68, 0.35)',
                            color: '#ff4444',
                            background: 'rgba(255, 68, 68, 0.08)'
                          }}
                          title="Xóa bài tập này"
                        >
                          Xóa
                        </button>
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

                  {/* Custom Metric Code */}
                  {metric === 'custom_python' && (
                    <div>
                      <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 4 }}>
                        Mã nguồn Python cho Custom Metric
                      </label>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 6 }}>
                        Viết hàm <code>compute_score(y_true, y_pred)</code> trả về giá trị float.
                      </div>
                      <textarea
                        rows={6}
                        value={customMetricCode}
                        onChange={e => setCustomMetricCode(e.target.value)}
                        placeholder={'def compute_score(y_true, y_pred):\n    # Viết logic tính điểm tại đây\n    from sklearn.metrics import accuracy_score\n    return accuracy_score(y_true, y_pred)'}
                        style={{
                          width: '100%',
                          padding: 10,
                          background: 'var(--bg-input)',
                          border: '1px solid var(--border-primary)',
                          borderRadius: 3,
                          color: 'var(--text-primary)',
                          fontFamily: 'monospace',
                          fontSize: '0.82rem',
                        }}
                      />
                      <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8, fontSize: '0.78rem', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={customHigherIsBetter}
                          onChange={e => setCustomHigherIsBetter(e.target.checked)}
                        />
                        <span>Điểm càng cao càng tốt</span>
                      </label>
                    </div>
                  )}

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

                  {/* Private vs Public Toggle for Problem */}
                  <div style={{
                    marginTop: 14,
                    padding: '12px 14px',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-secondary)',
                    borderRadius: 4
                  }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontWeight: 600, fontSize: '0.88rem', color: 'var(--text-primary)' }}>
                      <input
                        type="checkbox"
                        checked={!isPublic}
                        onChange={(e) => setIsPublic(!e.target.checked)}
                        style={{ width: 18, height: 18, cursor: 'pointer', accentColor: '#ffaa00' }}
                      />
                      <span>Đặt bài tập ở chế độ Private (Chỉ dùng cho Kỳ thi / Contest, ẩn khỏi /problems)</span>
                    </label>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 6, marginLeft: 28, lineHeight: 1.4 }}>
                      {!isPublic ? (
                        <span style={{ color: '#ffaa00', fontWeight: 500 }}>
                          Bài tập này sẽ <strong>bị ẩn hoàn toàn khỏi danh sách /problems</strong>. Thí sinh chỉ có thể làm bài khi tham gia Kỳ thi (Contest) chứa bài này.
                        </span>
                      ) : (
                        <span>
                          Bài tập đang ở chế độ <strong>Công khai</strong>: xuất hiện trên trang /problems để mọi người làm bài và luyện tập tự do.
                        </span>
                      )}
                    </div>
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
                      style={{ flex: 1, padding: '8px 10px', fontSize: '0.82rem', fontWeight: 600 }}
                    >
                      Tự động tách CSV (Dataset vừa/nhỏ)
                    </button>
                    <button
                      type="button"
                      onClick={() => setUploadMode('manual')}
                      className={`btn ${uploadMode === 'manual' ? 'btn-primary' : ''}`}
                      style={{ flex: 1, padding: '8px 10px', fontSize: '0.82rem', fontWeight: 600 }}
                    >
                      Tải thủ công từng file
                    </button>
                    <button
                      type="button"
                      onClick={() => setUploadMode('external')}
                      className={`btn ${uploadMode === 'external' ? 'btn-primary' : ''}`}
                      style={{ flex: 1, padding: '8px 10px', fontSize: '0.82rem', fontWeight: 600 }}
                    >
                      Liên kết ngoài (Drive / R2 / HF - Dataset lớn)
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
                  ) : uploadMode === 'manual' ? (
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
                  ) : (
                    /* External Mode: Google Drive / Cloudflare R2 / Hugging Face / S3 */
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                      <div style={{
                        padding: '12px 14px',
                        borderRadius: 4,
                        background: 'rgba(91, 155, 213, 0.08)',
                        border: '1px solid rgba(91, 155, 213, 0.3)',
                        fontSize: '0.82rem',
                        lineHeight: 1.5,
                        color: 'var(--text-secondary)'
                      }}>
                        <strong style={{ color: '#5b9bd5' }}>Giải pháp cho Dataset lớn:</strong> Dữ liệu huấn luyện và kiểm thử (ảnh, video, audio, parquet, dữ liệu bảng hàng gigabyte) được lưu trữ trên <strong>Google Drive / Cloudflare R2 / Hugging Face / S3</strong>. Thí sinh tải về qua liên kết ngoài. Máy chủ AI Judge chỉ cần lưu trữ file đáp án <code>y_answer.csv</code> để chấm điểm bài nộp.
                      </div>

                      <div style={{ background: 'var(--bg-primary)', padding: 12, borderRadius: 4, border: '1px solid var(--border-primary)' }}>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 4 }}>
                          1. Link tập huấn luyện (Train Dataset URL) *
                        </label>
                        <input
                          type="url"
                          value={trainUrl}
                          onChange={e => setTrainUrl(e.target.value)}
                          placeholder="VD: https://drive.google.com/file/d/... hoặc https://huggingface.co/datasets/..."
                          style={{
                            width: '100%',
                            padding: '7px 10px',
                            background: 'var(--bg-input)',
                            border: '1px solid var(--border-primary)',
                            borderRadius: 3,
                            color: 'var(--text-primary)',
                            fontSize: '0.84rem'
                          }}
                        />
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: 4 }}>
                          Thí sinh sẽ bấm nút tải hoặc được tự động chuyển hướng tới link này để tải dữ liệu huấn luyện.
                        </div>
                      </div>

                      <div style={{ background: 'var(--bg-primary)', padding: 12, borderRadius: 4, border: '1px solid var(--border-primary)' }}>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 4 }}>
                          2. Link tập kiểm thử (Test Dataset URL) *
                        </label>
                        <input
                          type="url"
                          value={testUrl}
                          onChange={e => setTestUrl(e.target.value)}
                          placeholder="VD: https://drive.google.com/file/d/... hoặc link tải test data"
                          style={{
                            width: '100%',
                            padding: '7px 10px',
                            background: 'var(--bg-input)',
                            border: '1px solid var(--border-primary)',
                            borderRadius: 3,
                            color: 'var(--text-primary)',
                            fontSize: '0.84rem'
                          }}
                        />
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: 4 }}>
                          Dữ liệu kiểm thử (không chứa nhãn) để thí sinh chạy inference sinh file dự đoán.
                        </div>
                      </div>

                      <div style={{ background: 'var(--bg-primary)', padding: 12, borderRadius: 4, border: '1px solid #5b9bd5' }}>
                        <label style={{ fontSize: '0.8rem', fontWeight: 700, display: 'block', marginBottom: 4, color: '#5b9bd5' }}>
                          3. File đáp án ẩn y_answer.csv (Ground Truth cho máy chấm) *
                        </label>
                        <input
                          type="file"
                          accept=".csv"
                          onChange={e => setExternalAnswerFile(e.target.files[0])}
                        />
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: 4 }}>
                          File CSV chỉ chứa cột định danh (ID) và nhãn đúng thực tế (vài KB/MB). Lưu bảo mật trên máy chủ để chấm điểm.
                        </div>
                      </div>

                      <div style={{ background: 'var(--bg-primary)', padding: 12, borderRadius: 4, border: '1px solid var(--border-primary)' }}>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 4 }}>
                          4. File sample_submission.csv (Mẫu nộp bài - Tùy chọn)
                        </label>
                        <input
                          type="file"
                          accept=".csv"
                          onChange={e => setExternalSampleFile(e.target.files[0])}
                        />
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: 4 }}>
                          Nếu không tải lên, hệ thống sẽ tự sinh file mẫu từ file <code>y_answer.csv</code>.
                        </div>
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
                      Kiểm tra tổng kết trước khi xuất bản
                    </h4>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: '0.82rem' }}>
                      <div><strong>Mã bài tập:</strong> <span style={{ fontFamily: 'monospace', color: '#5b9bd5' }}>{code}</span></div>
                      <div><strong>Tên bài tập:</strong> {name}</div>
                      <div><strong>Thể loại:</strong> {problemType}</div>
                      <div><strong>Metric:</strong> <span style={{ fontFamily: 'monospace', color: '#ffaa00' }}>{metric}</span></div>
                      <div><strong>Tỷ lệ Public / Private:</strong> {Math.round(publicRatio * 100)}% / {Math.round((1 - publicRatio) * 100)}%</div>
                      <div><strong>Giới hạn nộp:</strong> {maxSubs} lần/ngày</div>
                      <div><strong>Chế độ dữ liệu:</strong> {uploadMode === 'auto' ? 'Tự động tách CSV' : uploadMode === 'manual' ? 'Thủ công từng file' : 'Liên kết ngoài (Large Dataset)'}</div>
                      {uploadMode === 'auto' && (
                        <div><strong>Cột mục tiêu:</strong> <span style={{ color: '#00cc66', fontWeight: 700 }}>{targetCol}</span></div>
                      )}
                      {uploadMode === 'external' && (
                        <>
                          <div style={{ gridColumn: 'span 2' }}><strong>Train URL:</strong> <span style={{ fontFamily: 'monospace', color: '#5b9bd5', wordBreak: 'break-all' }}>{trainUrl}</span></div>
                          <div style={{ gridColumn: 'span 2' }}><strong>Test URL:</strong> <span style={{ fontFamily: 'monospace', color: '#5b9bd5', wordBreak: 'break-all' }}>{testUrl}</span></div>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="sidebox" style={{ padding: 14 }}>
                    <h5 style={{ margin: '0 0 8px', fontSize: '0.85rem' }}>Các file và liên kết trên Server:</h5>
                    <ul style={{ margin: 0, paddingLeft: 20, fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                      {uploadMode === 'external' ? (
                        <>
                          <li><strong>Tập Train ngoài:</strong> Thí sinh tải từ <code>{trainUrl}</code></li>
                          <li><strong>Tập Test ngoài:</strong> Thí sinh tải từ <code>{testUrl}</code></li>
                          <li><code>backend/datasets/{code}/y_answer.csv</code>: File đáp án chuẩn lưu trên Server để tính điểm {metric}.</li>
                          <li><code>backend/datasets/{code}/sample_submission.csv</code>: File nộp bài mẫu cho thí sinh.</li>
                        </>
                      ) : (
                        <>
                          <li><code>backend/datasets/{code}/train.csv</code>: File huấn luyện cho thí sinh tải về.</li>
                          <li><code>backend/datasets/{code}/X_test.csv</code>: File kiểm thử đầu vào không chứa đáp án.</li>
                          <li><code>backend/datasets/{code}/y_answer.csv</code>: Đáp án ẩn bảo mật để tính điểm {metric}.</li>
                          <li><code>backend/datasets/{code}/sample_submission.csv</code>: File mẫu định dạng nộp bài.</li>
                        </>
                      )}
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

      {/* ===== EDIT PROBLEM MODAL ===== */}
      {isEditModalOpen && (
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
            maxHeight: '92vh',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: '0 10px 30px rgba(0,0,0,0.5)'
          }}>
            {/* Header */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '14px 20px',
              borderBottom: '1px solid var(--border-primary)',
              background: 'var(--bg-table-header)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{
                  fontFamily: 'monospace',
                  fontSize: '0.85rem',
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: 3,
                  background: 'rgba(91, 155, 213, 0.2)',
                  color: '#5b9bd5',
                  border: '1px solid rgba(91, 155, 213, 0.4)'
                }}>
                  {editCode}
                </span>
                <h3 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--text-primary)' }}>
                  Chỉnh sửa thông tin bài tập
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '1.2rem', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            {/* Tab Navigation */}
            <div style={{ display: 'flex', borderBottom: '1px solid var(--border-secondary)', background: 'var(--bg-primary)' }}>
              {[
                { id: 'config', label: '1. Cấu hình bài toán' },
                { id: 'desc', label: '2. Mô tả (Markdown)' },
                { id: 'data', label: '3. Dữ liệu & Tập tin' },
              ].map(item => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setEditActiveTab(item.id)}
                  style={{
                    flex: 1,
                    padding: '10px 14px',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    border: 'none',
                    borderBottom: editActiveTab === item.id ? '2px solid #5b9bd5' : 'none',
                    background: editActiveTab === item.id ? 'rgba(91, 155, 213, 0.08)' : 'transparent',
                    color: editActiveTab === item.id ? '#5b9bd5' : 'var(--text-muted)',
                    cursor: 'pointer'
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Modal Body */}
            <div style={{ padding: 20, overflowY: 'auto', flex: 1 }}>
              {/* TAB 1: CONFIG */}
              {editActiveTab === 'config' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 4 }}>
                      Tên bài tập *
                    </label>
                    <input
                      type="text"
                      value={editName}
                      onChange={e => setEditName(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '7px 10px',
                        background: 'var(--bg-input)',
                        border: '1px solid var(--border-primary)',
                        borderRadius: 3,
                        color: 'var(--text-primary)',
                        fontSize: '0.88rem',
                        fontWeight: 600
                      }}
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <div>
                      <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 4 }}>
                        Thể loại bài toán
                      </label>
                      <select
                        value={editProblemType}
                        onChange={e => {
                          setEditProblemType(e.target.value);
                          const metrics = METRICS_BY_TYPE[e.target.value] || [];
                          if (metrics.length > 0 && !metrics.some(m => m.value === editMetric)) {
                            setEditMetric(metrics[0].value);
                          }
                        }}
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
                        Metric đánh giá
                      </label>
                      <select
                        value={editMetric}
                        onChange={e => setEditMetric(e.target.value)}
                        style={{
                          width: '100%',
                          padding: '6px 10px',
                          background: 'var(--bg-input)',
                          border: '1px solid var(--border-primary)',
                          borderRadius: 3,
                          color: 'var(--text-primary)'
                        }}
                      >
                        {(METRICS_BY_TYPE[editProblemType] || []).map(m => (
                          <option key={m.value} value={m.value}>{m.label}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Custom Metric Python Code if selected */}
                  {editMetric === 'custom_python' && (
                    <div style={{
                      padding: 12,
                      background: 'var(--bg-primary)',
                      border: '1px solid #ffaa00',
                      borderRadius: 4
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#ffaa00' }}>
                          Mã nguồn Python cho Custom Metric (hàm compute_score(y_true, y_pred))
                        </label>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.78rem', cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={editHigherIsBetter}
                            onChange={e => setEditHigherIsBetter(e.target.checked)}
                          />
                          <span>Điểm càng cao càng tốt</span>
                        </label>
                      </div>
                      <textarea
                        rows={6}
                        value={editCustomMetricCode}
                        onChange={e => setEditCustomMetricCode(e.target.value)}
                        placeholder={`def compute_score(y_true, y_pred):\n    # y_true, y_pred la 1D numpy array\n    import numpy as np\n    return float(np.mean(y_true == y_pred))`}
                        style={{
                          width: '100%',
                          padding: 10,
                          background: 'var(--bg-input)',
                          border: '1px solid var(--border-primary)',
                          borderRadius: 3,
                          color: 'var(--text-primary)',
                          fontFamily: 'monospace',
                          fontSize: '0.8rem'
                        }}
                      />
                    </div>
                  )}

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <div>
                      <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 4 }}>
                        Điểm chuẩn AC (Accepted Threshold)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={editThreshold}
                        onChange={e => setEditThreshold(parseFloat(e.target.value) || 0.8)}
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

                    <div>
                      <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 4 }}>
                        Giới hạn lượt nộp / ngày
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="50"
                        value={editMaxSubs}
                        onChange={e => setEditMaxSubs(parseInt(e.target.value) || 10)}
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
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 4 }}>
                      Tỷ lệ Public / Private: {Math.round(editPublicRatio * 100)}% Public / {Math.round((1 - editPublicRatio) * 100)}% Private
                    </label>
                    <input
                      type="range"
                      min="0.1"
                      max="0.9"
                      step="0.05"
                      value={editPublicRatio}
                      onChange={e => setEditPublicRatio(parseFloat(e.target.value))}
                      style={{ width: '100%' }}
                    />
                  </div>

                  {/* Mode & Status Toggles */}
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: 10,
                    padding: '12px 14px',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-secondary)',
                    borderRadius: 4
                  }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: '0.84rem' }}>
                      <input
                        type="checkbox"
                        checked={editIsPublic}
                        onChange={e => setEditIsPublic(e.target.checked)}
                        style={{ width: 16, height: 16, accentColor: '#00cc66' }}
                      />
                      <span><strong>Công khai</strong> trên /problems (bỏ chọn = Private chỉ thi)</span>
                    </label>

                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: '0.84rem' }}>
                      <input
                        type="checkbox"
                        checked={editIsActive}
                        onChange={e => setEditIsActive(e.target.checked)}
                        style={{ width: 16, height: 16, accentColor: '#00cc66' }}
                      />
                      <span><strong>Đang mở</strong> cho thí sinh (bỏ chọn = Tạm ẩn)</span>
                    </label>
                  </div>
                </div>
              )}

              {/* TAB 2: DESCRIPTION */}
              {editActiveTab === 'desc' && (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                      Mô tả bài toán (Hỗ trợ Markdown chi tiết)
                    </label>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button
                        type="button"
                        className={`btn ${editDescTab === 'edit' ? 'btn-primary' : ''}`}
                        style={{ padding: '2px 8px', fontSize: '0.72rem' }}
                        onClick={() => setEditDescTab('edit')}
                      >
                        Soạn thảo
                      </button>
                      <button
                        type="button"
                        className={`btn ${editDescTab === 'preview' ? 'btn-primary' : ''}`}
                        style={{ padding: '2px 8px', fontSize: '0.72rem' }}
                        onClick={() => setEditDescTab('preview')}
                      >
                        Xem trước
                      </button>
                    </div>
                  </div>

                  {editDescTab === 'edit' ? (
                    <textarea
                      rows={14}
                      value={editDescription}
                      onChange={e => setEditDescription(e.target.value)}
                      placeholder="Mô tả bối cảnh bài toán, ý nghĩa dữ liệu và nhiệm vụ của thí sinh..."
                      style={{
                        width: '100%',
                        padding: 12,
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
                      padding: 14,
                      minHeight: 250,
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-primary)',
                      borderRadius: 3,
                      fontSize: '0.85rem',
                      whiteSpace: 'pre-wrap'
                    }}>
                      {editDescription || <span style={{ color: 'var(--text-muted)' }}>Chưa có nội dung mô tả.</span>}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: DATA & FILES */}
              {editActiveTab === 'data' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {/* External URLs */}
                  <div style={{
                    padding: 12,
                    borderRadius: 4,
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-primary)'
                  }}>
                    <h5 style={{ margin: '0 0 8px', fontSize: '0.85rem', color: '#5b9bd5' }}>
                      Liên kết ngoài cho Dataset lớn (Tùy chọn):
                    </h5>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <div>
                        <label style={{ fontSize: '0.78rem', fontWeight: 600, display: 'block', marginBottom: 3 }}>
                          Link tập huấn luyện (Train Dataset URL)
                        </label>
                        <input
                          type="url"
                          value={editTrainUrl}
                          onChange={e => setEditTrainUrl(e.target.value)}
                          placeholder="https://drive.google.com/file/d/... hoặc link Cloudflare R2 / Hugging Face"
                          style={{
                            width: '100%',
                            padding: '6px 10px',
                            background: 'var(--bg-input)',
                            border: '1px solid var(--border-primary)',
                            borderRadius: 3,
                            color: 'var(--text-primary)',
                            fontSize: '0.82rem'
                          }}
                        />
                      </div>
                      <div>
                        <label style={{ fontSize: '0.78rem', fontWeight: 600, display: 'block', marginBottom: 3 }}>
                          Link tập kiểm thử (Test Dataset URL)
                        </label>
                        <input
                          type="url"
                          value={editTestUrl}
                          onChange={e => setEditTestUrl(e.target.value)}
                          placeholder="https://drive.google.com/file/d/... hoặc link Cloudflare R2 / Hugging Face"
                          style={{
                            width: '100%',
                            padding: '6px 10px',
                            background: 'var(--bg-input)',
                            border: '1px solid var(--border-primary)',
                            borderRadius: 3,
                            color: 'var(--text-primary)',
                            fontSize: '0.82rem'
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* File replacements */}
                  <div style={{
                    padding: 12,
                    borderRadius: 4,
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-primary)'
                  }}>
                    <h5 style={{ margin: '0 0 6px', fontSize: '0.85rem' }}>
                      Cập nhật / Thay thế tập tin (Chỉ chọn nếu cần thay đổi):
                    </h5>
                    <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '0 0 10px' }}>
                      Nếu không muốn thay đổi dữ liệu hiện tại, hãy để trống các ô file bên dưới.
                    </p>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                      <div style={{ padding: 8, border: '1px dashed var(--border-secondary)', borderRadius: 3 }}>
                        <label style={{ fontSize: '0.78rem', fontWeight: 600, display: 'block', marginBottom: 3, color: '#ffaa00' }}>
                          File đáp án y_answer.csv mới
                        </label>
                        <input type="file" accept=".csv" onChange={e => setEditAnswerFile(e.target.files[0])} />
                      </div>

                      <div style={{ padding: 8, border: '1px dashed var(--border-secondary)', borderRadius: 3 }}>
                        <label style={{ fontSize: '0.78rem', fontWeight: 600, display: 'block', marginBottom: 3 }}>
                          File sample_submission.csv mới
                        </label>
                        <input type="file" accept=".csv" onChange={e => setEditSampleFile(e.target.files[0])} />
                      </div>

                      <div style={{ padding: 8, border: '1px dashed var(--border-secondary)', borderRadius: 3 }}>
                        <label style={{ fontSize: '0.78rem', fontWeight: 600, display: 'block', marginBottom: 3 }}>
                          File train.csv mới (cục bộ)
                        </label>
                        <input type="file" accept=".csv" onChange={e => setEditTrainFile(e.target.files[0])} />
                      </div>

                      <div style={{ padding: 8, border: '1px dashed var(--border-secondary)', borderRadius: 3 }}>
                        <label style={{ fontSize: '0.78rem', fontWeight: 600, display: 'block', marginBottom: 3 }}>
                          File X_test.csv mới (cục bộ)
                        </label>
                        <input type="file" accept=".csv" onChange={e => setEditTestFile(e.target.files[0])} />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '12px 20px',
              borderTop: '1px solid var(--border-primary)',
              background: 'var(--bg-table-header)'
            }}>
              <button
                type="button"
                className="btn"
                onClick={() => setIsEditModalOpen(false)}
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleSaveEdit}
                disabled={editSubmitting}
                style={{ fontWeight: 700 }}
              >
                {editSubmitting ? 'Đang lưu thay đổi...' : 'Lưu thay đổi'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
