import React, { useEffect, useState, useRef } from 'react';
import { useParams, Link, useSearchParams } from 'react-router-dom';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { API, timeAgo, getScoreLevel, formatScore } from '../api';
import { useAuth } from '../AuthContext';
import { PROBLEM_METADATA } from '../problemData';

// ===== LaTeX & Control-Char Sanitizer =====
function sanitizeLatex(text) {
  if (!text) return '';
  return text
    // 1. Phục hồi các lệnh LaTeX bị escape nhầm sang ký tự điều khiển ASCII
    .replace(/[\x0c♠]rac/g, '\\frac')
    .replace(/\t(ext|imes|au|heta)/g, (_, m) => '\\t' + m)
    .replace(/\x09(ext|imes|au|heta)/g, (_, m) => '\\t' + m)
    .replace(/\x08(ar|eta|mathbf|egin)/g, (_, m) => '\\b' + m)
    .replace(/\r(ight)/g, (_, m) => '\\r' + m)
    .replace(/\x07(lpha)/g, (_, m) => '\\a' + m)
    .replace(/♠/g, '\\')
    // 2. Phục hồi các lệnh LaTeX bị mất dấu gạch chéo ngược (ext{...} -> \text{...}, imes -> \times)
    .replace(/(^|[^\w\\])ext(?=\{)/g, (_, p1) => p1 + '\\text')
    .replace(/(^|[^\w\\])imes(?=[^\w]|$)/g, (_, p1) => p1 + '\\times')
    .replace(/(^|[^\w\\])rac(?=\{)/g, (_, p1) => p1 + '\\frac');
}

// ===== KaTeX Safe Math Renderer =====
function renderMath(mathStr, displayMode = false) {
  try {
    let clean = (mathStr || '').trim();
    clean = sanitizeLatex(clean);
    // Thay thế các lệnh bị escape 2 lần (ví dụ \\frac -> \frac) nhưng giữ nguyên ngắt dòng LaTeX (\\)
    clean = clean.replace(/\\\\([a-zA-Z])/g, (_, c) => '\\' + c);
    return katex.renderToString(clean, {
      throwOnError: false,
      displayMode: displayMode,
    });
  } catch (err) {
    return `<code style="color: #ffaa00;">${mathStr}</code>`;
  }
}

// ===== Inline Markdown & Math Formatter =====
function formatInlineMarkdown(text) {
  if (!text) return '';
  const parts = [];
  let key = 0;
  // Match: $inline math$, **bold**, `inline code`, [link text](link url)
  const regex = /(\$[^$\n]+\$|\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let match;
  let lastIdx = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      parts.push(text.substring(lastIdx, match.index));
    }
    const token = match[0];
    if (token.startsWith('$') && token.endsWith('$') && token.length > 2) {
      const math = token.slice(1, -1);
      const html = renderMath(math, false);
      parts.push(
        <span
          key={key++}
          className="inline-math"
          style={{ display: 'inline-block', margin: '0 2px', verticalAlign: 'middle' }}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(<strong key={key++} style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code key={key++} style={{
          background: 'rgba(255, 255, 255, 0.08)',
          color: '#5b9bd5',
          padding: '2px 6px',
          borderRadius: 3,
          fontFamily: 'monospace',
          fontSize: '0.86em',
          border: '1px solid rgba(255, 255, 255, 0.12)'
        }}>
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('[') && token.includes('](') && token.endsWith(')')) {
      const splitIdx = token.indexOf('](');
      const linkText = token.slice(1, splitIdx);
      const linkUrl = token.slice(splitIdx + 2, -1);
      parts.push(
        <a
          key={key++}
          href={linkUrl}
          target="_blank"
          rel="noopener noreferrer"
          style={{ color: '#5b9bd5', textDecoration: 'underline' }}
        >
          {linkText}
        </a>
      );
    }
    lastIdx = regex.lastIndex;
  }
  if (lastIdx < text.length) {
    parts.push(text.substring(lastIdx));
  }
  return parts.length > 0 ? parts : text;
}

// ===== Rich Markdown & Math Block Renderer =====
function RichMarkdown({ content }) {
  if (!content) return null;

  const sanitizedContent = sanitizeLatex(content);
  const lines = sanitizedContent.split('\n');
  const elements = [];
  let inCodeBlock = false;
  let codeBuffer = [];
  let codeLang = '';

  let inMathBlock = false;
  let mathBuffer = [];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    // 1. Fenced Code Blocks (```)
    if (trimmed.startsWith('```')) {
      if (inCodeBlock) {
        const codeText = codeBuffer.join('\n');
        elements.push(
          <div key={`code-${i}`} style={{
            margin: '12px 0',
            background: 'var(--bg-code, #141414)',
            border: '1px solid var(--border-primary)',
            borderRadius: 4,
            overflow: 'hidden'
          }}>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '4px 10px',
              background: 'var(--bg-table-header)',
              borderBottom: '1px solid var(--border-secondary)',
              fontSize: '0.75rem',
              color: 'var(--text-muted)'
            }}>
              <span>{codeLang || 'CSV / Code'}</span>
              <button
                type="button"
                onClick={() => navigator.clipboard.writeText(codeText)}
                style={{
                  background: 'none', border: 'none', color: '#5b9bd5', cursor: 'pointer', fontSize: '0.75rem'
                }}
              >
                Sao chép
              </button>
            </div>
            <pre style={{
              margin: 0,
              padding: '10px 14px',
              fontFamily: 'monospace',
              fontSize: '0.85rem',
              color: '#dcdcdc',
              overflowX: 'auto',
              lineHeight: 1.5
            }}>
              {codeText}
            </pre>
          </div>
        );
        codeBuffer = [];
        inCodeBlock = false;
      } else {
        inCodeBlock = true;
        codeLang = trimmed.slice(3);
      }
      i++;
      continue;
    }

    if (inCodeBlock) {
      codeBuffer.push(line);
      i++;
      continue;
    }

    // 2. Multi-line Display Math ($$ ... $$)
    // 2.1 Display Math trên 1 dòng duy nhất: $$...$$
    if (trimmed.startsWith('$$') && trimmed.endsWith('$$') && trimmed.length > 4) {
      const math = trimmed.slice(2, -2);
      const html = renderMath(math, true);
      elements.push(
        <div
          key={`math-${i}`}
          className="katex-display-wrapper"
          style={{
            margin: '16px 0',
            padding: '10px 14px',
            background: 'rgba(91, 155, 213, 0.04)',
            borderRadius: 4,
            border: '1px solid rgba(91, 155, 213, 0.15)',
            overflowX: 'auto',
            textAlign: 'center'
          }}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
      i++;
      continue;
    }

    // 2.2 Mở khối Display Math nhiều dòng (ví dụ: "$$" hoặc "$$\\begin{bmatrix}")
    if (!inMathBlock && trimmed.startsWith('$$')) {
      inMathBlock = true;
      const firstLineContent = trimmed.slice(2).trim();
      if (firstLineContent) {
        mathBuffer.push(firstLineContent);
      }
      i++;
      continue;
    }

    // 2.3 Đang trong khối Display Math nhiều dòng
    if (inMathBlock) {
      if (trimmed.endsWith('$$')) {
        const lastLineContent = trimmed.slice(0, -2).trim();
        if (lastLineContent) {
          mathBuffer.push(lastLineContent);
        }
        const mathText = mathBuffer.join('\n');
        const html = renderMath(mathText, true);
        elements.push(
          <div
            key={`math-multi-${i}`}
            className="katex-display-wrapper"
            style={{
              margin: '16px 0',
              padding: '10px 14px',
              background: 'rgba(91, 155, 213, 0.04)',
              borderRadius: 4,
              border: '1px solid rgba(91, 155, 213, 0.15)',
              overflowX: 'auto',
              textAlign: 'center'
            }}
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
        mathBuffer = [];
        inMathBlock = false;
        i++;
        continue;
      }
      mathBuffer.push(line);
      i++;
      continue;
    }

    // 3. Markdown Tables (| Col 1 | Col 2 |)
    if (trimmed.startsWith('|') && trimmed.endsWith('|') && trimmed.includes('|')) {
      const tableLines = [];
      while (i < lines.length && lines[i].trim().startsWith('|') && lines[i].trim().endsWith('|')) {
        tableLines.push(lines[i].trim());
        i++;
      }
      if (tableLines.length >= 2) {
        const parseRow = (r) => r.split('|').slice(1, -1).map(c => c.trim());
        const headerCols = parseRow(tableLines[0]);
        const bodyLines = tableLines.slice(1).filter(r => !r.match(/^\|[-:\s|]+\|$/));

        elements.push(
          <div key={`table-${i}`} style={{ overflowX: 'auto', margin: '14px 0' }}>
            <table className="table striped" style={{
              width: '100%',
              fontSize: '0.85rem',
              borderCollapse: 'collapse',
              border: '1px solid var(--border-primary)',
              borderRadius: 4,
              overflow: 'hidden'
            }}>
              <thead>
                <tr style={{ background: 'var(--bg-table-header)', borderBottom: '1px solid var(--border-primary)' }}>
                  {headerCols.map((c, ci) => (
                    <th key={ci} style={{ padding: '8px 12px', textAlign: 'left', fontWeight: 700, color: '#5b9bd5' }}>
                      {formatInlineMarkdown(c)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {bodyLines.map((r, ri) => {
                  const cells = parseRow(r);
                  return (
                    <tr key={ri} style={{ borderBottom: '1px solid var(--border-secondary)' }}>
                      {cells.map((cell, ci) => (
                        <td key={ci} style={{ padding: '7px 12px', color: 'var(--text-secondary)' }}>
                          {formatInlineMarkdown(cell)}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        );
        continue;
      }
    }

    // 4. Headings
    if (line.startsWith('#### ')) {
      elements.push(
        <h4 key={i} style={{ fontSize: '0.98rem', fontWeight: 700, marginTop: 18, marginBottom: 8, color: '#5b9bd5' }}>
          {formatInlineMarkdown(line.slice(5))}
        </h4>
      );
    } else if (line.startsWith('### ')) {
      elements.push(
        <div key={i} style={{
          fontSize: '1.05rem',
          fontWeight: 700,
          color: 'var(--text-primary)',
          marginTop: 22,
          marginBottom: 10,
          paddingBottom: 4,
          borderBottom: '1px solid var(--border-secondary)',
          display: 'flex',
          alignItems: 'center',
          gap: 6
        }}>
          {formatInlineMarkdown(line.slice(4))}
        </div>
      );
    } else if (line.startsWith('## ')) {
      elements.push(
        <h2 key={i} style={{ fontSize: '1.18rem', fontWeight: 700, marginTop: 24, marginBottom: 12, color: '#5b9bd5' }}>
          {formatInlineMarkdown(line.slice(3))}
        </h2>
      );
    } else if (line.startsWith('# ')) {
      elements.push(
        <h1 key={i} style={{ fontSize: '1.3rem', fontWeight: 700, marginTop: 26, marginBottom: 14, color: '#fff' }}>
          {formatInlineMarkdown(line.slice(2))}
        </h1>
      );
    } else if (trimmed === '---' || trimmed === '***') {
      elements.push(<hr key={i} style={{ border: 'none', borderTop: '1px solid var(--border-primary)', margin: '18px 0' }} />);
    } else if (line.startsWith('> ')) {
      elements.push(
        <blockquote key={i} style={{
          margin: '10px 0',
          padding: '8px 14px',
          borderLeft: '4px solid #5b9bd5',
          background: 'rgba(91, 155, 213, 0.08)',
          borderRadius: '0 4px 4px 0',
          color: 'var(--text-secondary)',
          fontSize: '0.88rem'
        }}>
          {formatInlineMarkdown(line.slice(2))}
        </blockquote>
      );
    } else if (line.startsWith('- ') || line.startsWith('* ') || line.startsWith('• ')) {
      const itemText = line.replace(/^[-*•]\s+/, '');
      elements.push(
        <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 5, paddingLeft: 10, lineHeight: 1.65 }}>
          <span style={{ color: '#5b9bd5', fontWeight: 'bold' }}>•</span>
          <span style={{ color: 'var(--text-secondary)' }}>{formatInlineMarkdown(itemText)}</span>
        </div>
      );
    } else if (/^\d+\.\s+/.test(trimmed)) {
      const numMatch = trimmed.match(/^(\d+)\.\s+/);
      const itemText = trimmed.replace(/^\d+\.\s+/, '');
      elements.push(
        <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 5, paddingLeft: 10, lineHeight: 1.65 }}>
          <span style={{ color: '#5b9bd5', fontWeight: 'bold', fontFamily: 'monospace' }}>{numMatch[1]}.</span>
          <span style={{ color: 'var(--text-secondary)' }}>{formatInlineMarkdown(itemText)}</span>
        </div>
      );
    } else if (trimmed === '') {
      elements.push(<div key={i} style={{ height: 8 }} />);
    } else {
      elements.push(
        <p key={i} style={{ marginBottom: 8, lineHeight: 1.7, color: 'var(--text-secondary)' }}>
          {formatInlineMarkdown(line)}
        </p>
      );
    }
    i++;
  }

  return <div style={{ fontSize: '0.92rem' }}>{elements}</div>;
}

// ===== Sidebar Left Component =====
function ProblemSidebar({ problem, meta, user, token, onTabSelect }) {
  const code = problem.code;
  const m = (problem.metric || '').toLowerCase();
  const isRegression = m.includes('rmse') || m.includes('mae');

  return (
    <div style={{ width: 280, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* 1. Problem Specs Box */}
      <div className="sidebox">
        <h3>Thông số bài toán</h3>
        <div className="sidebox-content" style={{ padding: '4px 0' }}>
          {[
            { label: 'Mã bài', value: problem.code, isMono: true },
            { label: 'Loại bài toán', value: problem.problem_type?.toUpperCase() || 'CLASSIFICATION', isMono: false },
            { label: 'Metric', value: problem.metric?.toUpperCase(), isMono: true },
            { label: 'Giới hạn nộp', value: `${problem.max_submissions_per_day} lần/ngày`, isMono: false },
            { label: 'Tập Public', value: '30%', isMono: true },
            { label: 'Tập Private', value: '70%', isMono: true },
          ].map((item, idx) => (
            <div key={item.label} style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '7px 12px',
              borderBottom: idx < 5 ? '1px solid var(--border-secondary)' : 'none',
              fontSize: '0.84rem'
            }}>
              <span style={{ color: 'var(--text-muted)' }}>{item.label}</span>
              <span style={{
                fontFamily: item.isMono ? 'monospace' : 'inherit',
                fontWeight: 700,
                color: 'var(--text-primary)'
              }}>
                {item.value}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* 2. Action Button — nộp bài */}
      <button
        type="button"
        onClick={() => onTabSelect('submit')}
        className="btn btn-primary"
        style={{ width: '100%', padding: '9px 12px', fontSize: '0.88rem', fontWeight: 700 }}
      >
        Nộp bài dự đoán
      </button>

      {/* 3. Download Datasets Box */}
      <div className="sidebox">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingRight: 8 }}>
          <h3>Tập dữ liệu</h3>
          {problem.is_external_dataset && (
            <span style={{
              fontSize: '0.68rem',
              padding: '2px 6px',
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
        <div className="sidebox-content" style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '10px 12px' }}>
          {user ? (
            <>
              {problem.is_external_dataset && (
                <div style={{
                  fontSize: '0.76rem',
                  color: 'var(--text-muted)',
                  background: 'rgba(91, 155, 213, 0.06)',
                  padding: '6px 8px',
                  borderRadius: 4,
                  border: '1px solid rgba(91, 155, 213, 0.2)',
                  lineHeight: 1.4
                }}>
                  Bộ dữ liệu lớn được lưu trữ trên Cloud/Drive. Bấm nút dưới đây để chuyển hướng tới trang tải về:
                </div>
              )}
              <a
                href={problem.train_url || API.getDatasetDownloadUrl(code, 'train', token)}
                target={problem.train_url ? "_blank" : undefined}
                rel={problem.train_url ? "noopener noreferrer" : undefined}
                className="btn btn-primary"
                style={{ textAlign: 'center', padding: '6px 10px', fontSize: '0.82rem' }}
                download={!problem.train_url}
              >
                {problem.is_external_dataset ? 'Tải tập Huấn luyện (Train) ↗' : 'Tải train.csv (có nhãn)'}
              </a>
              <a
                href={problem.test_url || API.getDatasetDownloadUrl(code, 'test', token)}
                target={problem.test_url ? "_blank" : undefined}
                rel={problem.test_url ? "noopener noreferrer" : undefined}
                className="btn"
                style={{ textAlign: 'center', padding: '6px 10px', fontSize: '0.82rem' }}
                download={!problem.test_url}
              >
                {problem.is_external_dataset ? 'Tải tập Kiểm thử (Test) ↗' : 'Tải X_test.csv (không nhãn)'}
              </a>
              <a
                href={API.getDatasetDownloadUrl(code, 'sample', token)}
                className="btn"
                style={{ textAlign: 'center', padding: '5px 10px', fontSize: '0.78rem', color: 'var(--text-secondary)' }}
                download
              >
                Tải sample_submission.csv
              </a>
              <a
                href={API.getStarterNotebookUrl(code)}
                className="btn"
                style={{
                  textAlign: 'center', padding: '6px 10px', fontSize: '0.8rem',
                  background: 'rgba(246, 173, 60, 0.12)', color: '#f6ad3c',
                  border: '1px solid rgba(246, 173, 60, 0.4)', fontWeight: 600,
                }}
                download
                title="Tải notebook starter (.ipynb) rồi tải lên colab.research.google.com"
              >
                Tải notebook Colab (.ipynb)
              </a>
              <Link
                to="/huong-dan-api"
                className="btn"
                style={{ textAlign: 'center', padding: '5px 10px', fontSize: '0.76rem', background: 'transparent', color: 'var(--text-muted)', border: '1px dashed var(--border-primary)' }}
              >
                Hướng dẫn nộp bài qua API / Colab
              </Link>
            </>
          ) : (
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', textAlign: 'center', padding: '4px 0' }}>
              <Link to="/login" style={{ color: '#5b9bd5', fontWeight: 600 }}>Đăng nhập</Link> để tải dữ liệu.
            </div>
          )}
          <button
            type="button"
            onClick={() => onTabSelect('data')}
            className="btn"
            style={{ padding: '5px 10px', fontSize: '0.8rem', background: 'transparent', border: '1px dashed var(--border-primary)' }}
          >
            Xem từ điển dữ liệu
          </button>
        </div>
      </div>

      {/* 3. Output Format Box */}
      {(() => {
        let targetCol = meta?.target_column;
        if (!targetCol) {
          if (code === 'VOAI25-BAHNAR-CLS') targetCol = 'nhan';
          else if (code === 'VOAI25-BAHNAR-TRANS') targetCol = 'ban_dich';
          else if (code === 'VOAI25-JIGSAW') targetCol = 'pieces_order';
          else if (code === 'OLP26-DIMABSA') targetCol = 'valence';
          else if (code === 'OLP26-NORDLAND') targetCol = 'position';
          else if (code === 'OLP25-ZH-VI') targetCol = 'tieng_viet';
          else if (code === 'OLP25-SIGNLANG') targetCol = 'label';
          else if (code.startsWith('IOAI-HYPERSPACE')) targetCol = 'target';
          else if (code === 'IOAI-BOBAI') targetCol = 'language';
          else if (code === 'IOAI-2025-ANTIQUE') targetCol = 'label';
          else if (code === 'IOAI-2025-WORD-SEG') targetCol = 'segmented';
          else if (code === 'IOAI-2026-ROBOT') targetCol = 'action';
          else if (code === 'IOAI-2026-GHOST') targetCol = 'boundary';
          else targetCol = '(cột dự đoán)';
        }

        const testRows = meta?.files?.find(f => f.name === 'X_test.csv')?.rows;
        const m = (problem.metric || '').toLowerCase();
        const isRegression = m.includes('rmse') || m.includes('mae') || m.includes('smape') || m.includes('r2');
        const isAuc = m.includes('auc');

        let validValues = '0 hoặc 1 (nhị phân)';
        if (code === 'VOAI25-BAHNAR-CLS') {
          validValues = '0 hoặc 1 (1: chuẩn Ba Na, 0: không chuẩn)';
        } else if (code === 'VOAI25-BAHNAR-TRANS' || code === 'OLP25-ZH-VI' || code === 'IOAI-2025-WORD-SEG') {
          validValues = 'Chuỗi văn bản (String) kết quả';
        } else if (code === 'VOAI25-JIGSAW') {
          validValues = 'Chuỗi 15 số (0-14) cách nhau bằng dấu cách';
        } else if (code === 'OLP26-DIMABSA') {
          validValues = 'Số thực float trong đoạn [1.00, 9.00]';
        } else if (code === 'OLP26-NORDLAND') {
          validValues = 'Số nguyên vị trí (position integer)';
        } else if (code === 'OLP25-SIGNLANG') {
          validValues = '10 lớp cử chỉ: Cam_on, Xin_loi, Chao_ban...';
        } else if (isRegression) {
          validValues = 'Số thực (float), ví dụ: 24.5';
        } else if (isAuc) {
          validValues = 'Xác suất float [0.0, 1.0] hoặc nhị phân 0/1';
        } else if (problem.problem_type === 'nlp' && m.includes('f1')) {
          validValues = 'Tên nhãn phân loại hoặc số nguyên';
        }

        return (
          <div className="sidebox" style={{ border: '1px solid rgba(91,155,213,0.35)', boxShadow: '0 0 10px rgba(91,155,213,0.08)' }}>
            <h3 style={{ color: '#5b9bd5' }}>Định dạng nộp bài</h3>
            <div className="sidebox-content" style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 10 }}>

              {/* File name */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.82rem' }}>
                <span style={{ color: 'var(--text-muted)' }}>Tên file</span>
                <code style={{ background: 'rgba(91,155,213,0.12)', color: '#5b9bd5', padding: '2px 7px', borderRadius: 3, fontWeight: 700 }}>predictions.csv</code>
              </div>

              {/* Column */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.82rem' }}>
                <span style={{ color: 'var(--text-muted)' }}>Tên cột</span>
                <code style={{ background: 'rgba(0,204,102,0.1)', color: '#00cc66', padding: '2px 7px', borderRadius: 3, fontWeight: 700 }}>{targetCol}</code>
              </div>

              {/* Row count */}
              {testRows && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.82rem' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Số dòng</span>
                  <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#ffaa00' }}>{testRows} dòng</span>
                </div>
              )}

              {/* Valid values */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', fontSize: '0.82rem', gap: 6 }}>
                <span style={{ color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>Giá trị hợp lệ</span>
                <span style={{ fontFamily: 'monospace', color: 'var(--text-secondary)', textAlign: 'right', fontSize: '0.78rem' }}>{validValues}</span>
              </div>

              {/* Visual preview */}
              <div style={{ background: 'var(--bg-code, #141414)', border: '1px solid var(--border-secondary)', borderRadius: 4, padding: '8px 10px', fontFamily: 'monospace', fontSize: '0.78rem', color: '#dcdcdc', lineHeight: 1.7, whiteSpace: 'pre', overflowX: 'auto' }}>
                {meta?.sub_preview && meta.sub_preview.length > 0 ? (
                  (() => {
                    const cols = Object.keys(meta.sub_preview[0]);
                    return (
                      <>
                        <span style={{ color: '#00cc66', fontWeight: 700 }}>{cols.join(',')}</span>{'\n'}
                        {meta.sub_preview.slice(0, 3).map((r, ri) => (
                          <span key={ri}>{cols.map(c => r[c]).join(',')}{'\n'}</span>
                        ))}
                        <span style={{ color: 'var(--text-muted)' }}>...</span>
                      </>
                    );
                  })()
                ) : code === 'VOAI25-BAHNAR-CLS' ? (
                  <><span style={{ color: '#00cc66', fontWeight: 700 }}>id,nhan</span>{'\n'}0,1{'\n'}1,0{'\n'}<span style={{ color: 'var(--text-muted)' }}>...</span></>
                ) : code === 'VOAI25-BAHNAR-TRANS' ? (
                  <><span style={{ color: '#00cc66', fontWeight: 700 }}>id,ban_dich</span>{'\n'}0,Để đầu tư xây dựng nhà ở...{'\n'}<span style={{ color: 'var(--text-muted)' }}>...</span></>
                ) : code === 'VOAI25-JIGSAW' ? (
                  <><span style={{ color: '#00cc66', fontWeight: 700 }}>image_filename,pieces_order</span>{'\n'}masterpiece_1000.png,3 11 0 7 14 2 9...{'\n'}<span style={{ color: 'var(--text-muted)' }}>...</span></>
                ) : code === 'OLP26-DIMABSA' ? (
                  <><span style={{ color: '#00cc66', fontWeight: 700 }}>id,valence</span>{'\n'}DIM_2000,7.80{'\n'}DIM_2001,2.50{'\n'}<span style={{ color: 'var(--text-muted)' }}>...</span></>
                ) : code === 'OLP26-NORDLAND' ? (
                  <><span style={{ color: '#00cc66', fontWeight: 700 }}>query_id,position</span>{'\n'}q_00000,9045{'\n'}q_00001,9120{'\n'}<span style={{ color: 'var(--text-muted)' }}>...</span></>
                ) : code === 'OLP25-ZH-VI' ? (
                  <><span style={{ color: '#00cc66', fontWeight: 700 }}>id,tieng_viet</span>{'\n'}0,Tôi sẽ mang cho bạn một ít .{'\n'}<span style={{ color: 'var(--text-muted)' }}>...</span></>
                ) : code === 'OLP25-SIGNLANG' ? (
                  <><span style={{ color: '#00cc66', fontWeight: 700 }}>sample_id,label</span>{'\n'}sign_1651,Cam_on{'\n'}sign_1922,Xin_loi{'\n'}<span style={{ color: 'var(--text-muted)' }}>...</span></>
                ) : isRegression ? (
                  <><span style={{ color: '#00cc66', fontWeight: 700 }}>{targetCol}</span>{'\n'}24.5{'\n'}18.2{'\n'}33.0{'\n'}<span style={{ color: 'var(--text-muted)' }}>...</span></>
                ) : (
                  <><span style={{ color: '#00cc66', fontWeight: 700 }}>{targetCol}</span>{'\n'}1{'\n'}0{'\n'}1{'\n'}<span style={{ color: 'var(--text-muted)' }}>...</span></>
                )}
              </div>

              {/* Download sample button */}
              {user ? (
                <a
                  href={`${API.base}/api/problems/${code}/download/sample`}
                  className="btn btn-primary"
                  style={{ textAlign: 'center', padding: '6px 10px', fontSize: '0.82rem', background: 'rgba(91,155,213,0.18)', border: '1px solid rgba(91,155,213,0.45)', color: '#5b9bd5', fontWeight: 700 }}
                  download="sample_submission.csv"
                >
                  Tải sample_submission.csv
                </a>
              ) : (
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', textAlign: 'center' }}>
                  <Link to="/login" style={{ color: '#5b9bd5' }}>Đăng nhập</Link> để tải file mẫu
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* 4. Score Scale Guidelines */}
      <div className="sidebox">
        <h3>Thang điểm màu</h3>
        <div className="sidebox-content" style={{ padding: '8px 12px', display: 'flex', flexDirection: 'column', gap: 6 }}>
          {(() => {
            const m = (problem.metric || '').toLowerCase();
            const ac = problem.ac_threshold;
            const isReg = m.includes('rmse') || m.includes('mae') || m.includes('smape');
            const isPercent = m.includes('custom') || m.includes('accuracy') || m.includes('recall') || m.includes('ppa');

            let highText = isReg ? `≤ ${ac || 3.0}` : isPercent ? `≥ ${ac || 70.0}%` : `≥ ${ac ? (ac * 100).toFixed(0) + '%' : '80.0%'}`;
            let midText = isReg ? `${ac || 3.0} - ${(ac || 3.0) * 1.5}` : isPercent ? `50.0% - ${ac || 70.0}%` : `50.0% - ${ac ? (ac * 100).toFixed(0) + '%' : '80.0%'}`;
            let lowText = isReg ? `> ${(ac || 3.0) * 1.5}` : `< 50.0%`;

            return (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 8px', background: 'rgba(0, 204, 102, 0.08)', borderRadius: 3 }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#00cc66' }}>Cao (Đạt AC)</span>
                  <span style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '0.85rem', color: '#00cc66' }}>
                    {highText}
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 8px', background: 'rgba(255, 170, 0, 0.08)', borderRadius: 3 }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#ffaa00' }}>Vừa</span>
                  <span style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '0.85rem', color: '#ffaa00' }}>
                    {midText}
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 8px', background: 'rgba(255, 68, 68, 0.08)', borderRadius: 3 }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#ff4444' }}>Thấp</span>
                  <span style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '0.85rem', color: '#ff4444' }}>
                    {lowText}
                  </span>
                </div>
              </>
            );
          })()}
        </div>
      </div>

    </div>
  );
}

// ===== Kaggle-Style Data Explorer Component =====
function KaggleDataExplorer({ problem, meta, user }) {
  const [selectedFile, setSelectedFile] = useState('train.csv');
  const [viewMode, setViewMode] = useState('table'); // 'table' | 'columns'
  const code = problem.code;

  const currentFileMeta = meta?.files?.find(f => f.name === selectedFile) || meta?.files?.[0] || {
    name: 'train.csv', rows: 0, cols: 0, size: '0 KB', desc: ''
  };

  const getPreviewRows = () => {
    if (selectedFile === 'train.csv') return meta?.train_preview || [];
    if (selectedFile === 'X_test.csv') return meta?.test_preview || [];
    if (selectedFile === 'sample_submission.csv') return meta?.sub_preview || [];
    return meta?.train_preview || [];
  };

  const previewRows = getPreviewRows();
  const columns = previewRows.length > 0 ? Object.keys(previewRows[0]) : [];

  const isTrain = selectedFile.includes('train');
  const isTest = selectedFile.includes('test') || selectedFile.includes('X_test');
  const isSample = selectedFile.includes('sample');
  const downloadUrl = isTrain
    ? (problem?.train_url || `${API.base}/api/problems/${code}/download/train`)
    : isTest
    ? (problem?.test_url || `${API.base}/api/problems/${code}/download/test`)
    : isSample
    ? `${API.base}/api/problems/${code}/download/sample`
    : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* External Dataset Notice Banner if problem uses external large dataset */}
      {problem?.is_external_dataset && (
        <div style={{
          padding: '16px 18px',
          borderRadius: 4,
          background: 'rgba(91, 155, 213, 0.08)',
          border: '1px solid rgba(91, 155, 213, 0.35)',
          display: 'flex',
          flexDirection: 'column',
          gap: 10
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{
                background: '#5b9bd5',
                color: '#fff',
                padding: '2px 8px',
                borderRadius: 3,
                fontSize: '0.75rem',
                fontWeight: 700
              }}>
                LARGE DATASET
              </span>
              <strong style={{ fontSize: '0.95rem', color: 'var(--text-primary)' }}>Bộ dữ liệu lưu trữ đám mây ngoài</strong>
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Google Drive / Cloudflare R2 / Hugging Face / S3
            </div>
          </div>
          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            Bài toán này sử dụng tập dữ liệu quy mô lớn. Thí sinh tải dữ liệu theo 2 liên kết bên dưới, giải nén và huấn luyện mô hình (trên GPU cá nhân hoặc Google Colab / Kaggle). Sau khi huấn luyện, xuất file dự đoán <code>predictions.csv</code> khớp số dòng với tập kiểm thử và nộp bài.
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
            {problem.train_url && (
              <a
                href={problem.train_url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary"
                style={{ padding: '7px 16px', fontSize: '0.82rem', fontWeight: 600 }}
              >
                Mở link tải tập Huấn luyện (Train) ↗
              </a>
            )}
            {problem.test_url && (
              <a
                href={problem.test_url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn"
                style={{ padding: '7px 16px', fontSize: '0.82rem', fontWeight: 600 }}
              >
                Mở link tải tập Kiểm thử (Test) ↗
              </a>
            )}
            <a
              href={`${API.base}/api/problems/${code}/download/sample`}
              className="btn"
              style={{ padding: '7px 14px', fontSize: '0.82rem' }}
              download
            >
              Tải file mẫu sample_submission.csv
            </a>
          </div>
        </div>
      )}
      
      {/* 1. Kaggle File Selector Bar */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 10,
        background: 'var(--bg-table-header)',
        border: '1px solid var(--border-primary)',
        borderRadius: 4,
        padding: '10px 14px'
      }}>
        {/* File Pills */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>TẬP TIN:</span>
          {meta?.files?.map(f => {
            const active = selectedFile === f.name;
            return (
              <button
                key={f.name}
                type="button"
                onClick={() => setSelectedFile(f.name)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '5px 12px',
                  borderRadius: 4,
                  border: active ? '1px solid #5b9bd5' : '1px solid var(--border-primary)',
                  background: active ? 'rgba(91, 155, 213, 0.18)' : 'var(--bg-secondary)',
                  color: active ? '#5b9bd5' : 'var(--text-secondary)',
                  cursor: 'pointer',
                  fontWeight: active ? 700 : 500,
                  fontSize: '0.84rem',
                  transition: 'all 0.15s ease'
                }}
              >
                <span style={{ fontFamily: 'monospace' }}>{f.name}</span>
                <span style={{
                  fontSize: '0.72rem',
                  padding: '1px 5px',
                  borderRadius: 3,
                  background: active ? '#5b9bd5' : 'var(--bg-button)',
                  color: active ? '#fff' : 'var(--text-muted)',
                  fontWeight: 600
                }}>
                  {f.rows} rows
                </span>
              </button>
            );
          })}
        </div>

        {/* Download Button */}
        <div>
          {downloadUrl ? (
            user ? (
              <a
                href={downloadUrl}
                className="btn btn-primary"
                style={{ padding: '5px 14px', fontSize: '0.84rem', display: 'flex', alignItems: 'center', gap: 6 }}
                download
              >
                Tải {selectedFile} ({currentFileMeta.size})
              </a>
            ) : (
              <Link to="/login" style={{ fontSize: '0.82rem', color: '#5b9bd5', fontWeight: 600 }}>
                Đăng nhập để tải file
              </Link>
            )
          ) : (
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{currentFileMeta.size}</span>
          )}
        </div>
      </div>

      {/* 2. Kaggle Dataset Summary & Mode Switch */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '10px 14px',
        background: 'var(--bg-table-header)',
        border: '1px solid var(--border-primary)',
        borderRadius: 4,
        fontSize: '0.85rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <span style={{ fontWeight: 700, fontFamily: 'monospace', color: '#5b9bd5', fontSize: '0.92rem' }}>
            {selectedFile}
          </span>
          <span style={{ color: 'var(--text-muted)' }}>•</span>
          <span style={{ color: 'var(--text-secondary)' }}>
            <strong>{currentFileMeta.rows}</strong> dòng
          </span>
          <span style={{ color: 'var(--text-muted)' }}>•</span>
          <span style={{ color: 'var(--text-secondary)' }}>
            <strong>{currentFileMeta.cols || columns.length}</strong> cột
          </span>
          <span style={{ color: 'var(--text-muted)' }}>•</span>
          <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>
            {currentFileMeta.desc}
          </span>
        </div>

        {/* View Toggle */}
        <div style={{ display: 'flex', gap: 4 }}>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            style={{
              padding: '4px 10px',
              fontSize: '0.78rem',
              borderRadius: 3,
              border: '1px solid var(--border-primary)',
              background: viewMode === 'table' ? '#5b9bd5' : 'var(--bg-button)',
              color: viewMode === 'table' ? '#fff' : 'var(--text-secondary)',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            Dạng bảng (Table)
          </button>
          <button
            type="button"
            onClick={() => setViewMode('columns')}
            style={{
              padding: '4px 10px',
              fontSize: '0.78rem',
              borderRadius: 3,
              border: '1px solid var(--border-primary)',
              background: viewMode === 'columns' ? '#5b9bd5' : 'var(--bg-button)',
              color: viewMode === 'columns' ? '#fff' : 'var(--text-secondary)',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            Chi tiết cột (Columns)
          </button>
        </div>
      </div>

      {/* 3. MODE: Table Preview (Kaggle Spreadsheet) */}
      {viewMode === 'table' && (
        <div style={{
          border: '1px solid var(--border-primary)',
          borderRadius: 4,
          overflow: 'hidden',
          background: 'var(--bg-secondary)'
        }}>
          <div style={{ overflowX: 'auto', maxHeight: 420 }}>
            <table style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontSize: '0.82rem',
              fontFamily: "'Source Sans Pro', sans-serif"
            }}>
              {/* Header */}
              <thead>
                <tr style={{ background: 'var(--bg-table-header)', borderBottom: '2px solid var(--border-primary)' }}>
                  {/* Row Index Column Header */}
                  <th style={{
                    padding: '8px 10px',
                    width: 45,
                    textAlign: 'center',
                    color: 'var(--text-muted)',
                    borderRight: '1px solid var(--border-secondary)',
                    fontFamily: 'monospace',
                    fontSize: '0.75rem'
                  }}>
                    #
                  </th>

                  {columns.map(col => {
                    const isTarget = col.toLowerCase() === (meta?.target_column || '').toLowerCase() ||
                      col === 'Survived' || col === 'species' || col === 'Outcome' || col === 'medv' || col === 'label';
                    const dtype = meta?.column_types?.[col] || (typeof previewRows[0]?.[col] === 'number' ? 'float64' : 'object');

                    return (
                      <th
                        key={col}
                        style={{
                          padding: '8px 12px',
                          textAlign: 'left',
                          borderRight: '1px solid var(--border-secondary)',
                          background: isTarget ? 'rgba(0, 204, 102, 0.12)' : 'inherit',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                          <span style={{
                            fontFamily: 'monospace',
                            fontWeight: 700,
                            color: isTarget ? '#00cc66' : 'var(--text-primary)',
                            fontSize: '0.85rem'
                          }}>
                            {col}
                          </span>
                          {isTarget && (
                            <span style={{
                              fontSize: '0.65rem',
                              padding: '1px 5px',
                              borderRadius: 3,
                              background: '#00cc66',
                              color: '#fff',
                              fontWeight: 800,
                              textTransform: 'uppercase'
                            }}>
                              target
                            </span>
                          )}
                        </div>
                        <div style={{
                          fontFamily: 'monospace',
                          fontSize: '0.72rem',
                          color: isTarget ? '#00cc66aa' : 'var(--text-muted)',
                          fontWeight: 500
                        }}>
                          {dtype}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>

              {/* Rows */}
              <tbody>
                {previewRows.map((row, rIdx) => (
                  <tr
                    key={rIdx}
                    style={{
                      background: rIdx % 2 === 0 ? 'var(--bg-table-row)' : 'var(--bg-table-row-alt)',
                      borderBottom: '1px solid var(--border-secondary)',
                      transition: 'background 0.1s ease'
                    }}
                  >
                    {/* Index Cell */}
                    <td style={{
                      padding: '7px 10px',
                      textAlign: 'center',
                      color: 'var(--text-muted)',
                      borderRight: '1px solid var(--border-secondary)',
                      fontFamily: 'monospace',
                      fontSize: '0.75rem',
                      fontWeight: 600
                    }}>
                      {rIdx}
                    </td>

                    {/* Data Cells */}
                    {columns.map(col => {
                      const val = row[col];
                      const isTarget = col.toLowerCase() === (meta?.target_column || '').toLowerCase() ||
                        col === 'Survived' || col === 'species' || col === 'Outcome' || col === 'medv' || col === 'label';
                      const isNull = val === null || val === undefined || val === '' || String(val).toLowerCase() === 'nan';

                      return (
                        <td
                          key={col}
                          style={{
                            padding: '7px 12px',
                            borderRight: '1px solid var(--border-secondary)',
                            fontFamily: typeof val === 'number' || !isNaN(Number(val)) ? 'monospace' : 'inherit',
                            color: isTarget ? '#00cc66' : isNull ? '#ffaa00' : 'var(--text-primary)',
                            fontWeight: isTarget ? 700 : 400,
                            whiteSpace: 'nowrap'
                          }}
                        >
                          {isNull ? (
                            <span style={{ fontStyle: 'italic', opacity: 0.8, color: '#ffaa00' }}>NaN</span>
                          ) : (
                            String(val)
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Table Footer */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '8px 14px',
            background: 'var(--bg-table-header)',
            borderTop: '1px solid var(--border-primary)',
            fontSize: '0.78rem',
            color: 'var(--text-muted)'
          }}>
            <span>Hiển thị <strong>5</strong> dòng đầu tiên của tập dữ liệu (Tổng: {currentFileMeta.rows} dòng)</span>
            <span>Cuộn ngang để xem tất cả {columns.length} cột ➔</span>
          </div>
        </div>
      )}

      {/* 4. MODE: Columns Detail View (Kaggle Column Explorer) */}
      {viewMode === 'columns' && meta?.dictionary && (
        <div style={{ border: '1px solid var(--border-primary)', borderRadius: 4, overflow: 'hidden' }}>
          <table className="table striped" style={{ width: '100%', fontSize: '0.85rem', margin: 0 }}>
            <thead>
              <tr style={{ background: 'var(--bg-table-header)' }}>
                <th style={{ width: '22%' }}>Tên cột (Feature)</th>
                <th style={{ width: '16%' }}>Kiểu dữ liệu</th>
                <th style={{ width: '14%' }}>Vai trò</th>
                <th>Mô tả ý nghĩa thực tế</th>
                <th style={{ width: '20%' }}>Giá trị mẫu</th>
              </tr>
            </thead>
            <tbody>
              {meta.dictionary.map(item => {
                const isTarget = item.col.includes('Target') || item.col === meta?.target_column;
                return (
                  <tr key={item.col}>
                    <td style={{ fontFamily: 'monospace', fontWeight: 700, color: isTarget ? '#00cc66' : '#5b9bd5' }}>
                      {item.col}
                    </td>
                    <td>
                      <code style={{ fontSize: '0.75rem', padding: '2px 5px', background: 'rgba(255,255,255,0.06)', borderRadius: 3 }}>
                        {item.type}
                      </code>
                    </td>
                    <td>
                      <span style={{
                        fontSize: '0.72rem',
                        padding: '2px 6px',
                        borderRadius: 3,
                        background: isTarget ? '#00cc6622' : 'rgba(91,155,213,0.15)',
                        color: isTarget ? '#00cc66' : '#5b9bd5',
                        fontWeight: 600
                      }}>
                        {isTarget ? 'Target' : 'Feature'}
                      </span>
                    </td>
                    <td style={{ color: 'var(--text-primary)' }}>{item.desc}</td>
                    <td style={{ fontFamily: 'monospace', color: 'var(--text-muted)', fontSize: '0.8rem' }}>{item.sample}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ===== Submission Result Banner =====
function SubmissionResultBanner({ result, metric }) {
  if (!result) return null;
  const sl = getScoreLevel(result.public_score, metric);
  const scoreText = formatScore(result.public_score, metric);

  return (
    <div style={{
      border: `1px solid ${sl.color}`,
      borderRadius: 4,
      padding: '14px 16px',
      background: `${sl.color}15`,
      marginBottom: 16,
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <span style={{
            fontSize: '0.8rem',
            padding: '3px 8px',
            borderRadius: 3,
            background: sl.color,
            color: '#111',
            fontWeight: 700,
            textTransform: 'uppercase'
          }}>
            Mức đánh giá: {sl.label}
          </span>
          <span style={{ marginLeft: 10, fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
            {sl.text}
          </span>
        </div>
        <div style={{ fontFamily: 'monospace', fontSize: '1.5rem', fontWeight: 700, color: sl.color }}>
          {scoreText}
        </div>
      </div>
      
      <div style={{ width: '100%', height: 6, background: '#333', borderRadius: 3, margin: '10px 0 6px', overflow: 'hidden' }}>
        <div style={{ width: `${sl.pct}%`, height: '100%', background: sl.color, borderRadius: 3, transition: 'width 0.4s ease' }} />
      </div>

      <div style={{ marginTop: 6, fontSize: '0.8rem', color: 'var(--text-muted)', display: 'flex', gap: 16, flexWrap: 'wrap' }}>
        <span>Tổng mẫu kiểm thử: <strong>{result.n_total}</strong></span>
        <span>Tập Public: <strong>{result.n_public} mẫu</strong> ({((result.n_public / (result.n_total || 1)) * 100).toFixed(0)}%)</span>
        <span>Lượt nộp còn lại hôm nay: <strong>{result.remaining_today}</strong> lần</span>
      </div>
    </div>
  );
}

// ===== Main Problem Page Component =====
export default function ProblemPage() {
  const { code } = useParams();
  const [searchParams] = useSearchParams();
  const contestId = searchParams.get('contest_id');
  const [contestInfo, setContestInfo] = useState(null);

  const { user, token } = useAuth();
  const [problem, setProblem] = useState(null);
  const [activeTab, setActiveTab] = useState('statement');
  const [submitMode, setSubmitMode] = useState('file');
  const [file, setFile] = useState(null);
  const [text, setText] = useState('');
  const [desc, setDesc] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [mySubmissions, setMySubmissions] = useState([]);
  const fileRef = useRef();

  // Cooldown countdown timer
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown(prev => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  // Preview Modal State
  const [previewSub, setPreviewSub] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewData, setPreviewData] = useState(null);
  const [previewError, setPreviewError] = useState('');

  const openPreview = async (sub) => {
    setPreviewSub(sub);
    setPreviewLoading(true);
    setPreviewError('');
    setPreviewData(null);
    try {
      const data = await API.previewSubmission(sub.id, token);
      setPreviewData(data);
    } catch (err) {
      setPreviewError(err.message || 'Không thể xem nội dung bài nộp.');
    } finally {
      setPreviewLoading(false);
    }
  };

  // Bài do admin tạo động không được mượn metadata/ảnh Titanic của AI-001.
  const meta = PROBLEM_METADATA[code] || null;

  // Kiểm tra file hợp lệ: đúng đuôi .csv/.txt, không rỗng, không quá lớn
  const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB (khớp giới hạn backend)
  const validateFile = (f) => {
    if (!f) return 'Vui lòng chọn file.';
    const name = (f.name || '').toLowerCase().trim();
    if (!name.endsWith('.csv') && !name.endsWith('.txt')) {
      return 'File không hợp lệ! Chỉ chấp nhận định dạng .csv hoặc .txt.';
    }
    if (f.size === 0) return 'File rỗng! Vui lòng chọn file có nội dung.';
    if (f.size > MAX_FILE_SIZE) {
      return `File quá lớn (${(f.size / 1024 / 1024).toFixed(1)}MB). Giới hạn tối đa 10MB.`;
    }
    return '';
  };

  const pickFile = (f) => {
    const err = validateFile(f);
    if (err) { setError(err); setFile(null); return; }
    setError('');
    setFile(f);
  };


  useEffect(() => {
    API.getProblem(code, contestId).then(setProblem).catch(() => {
      setProblem(null);
    });
    if (user && token) {
      API.mySubmissions(code, token).then(setMySubmissions).catch(() => {
        setMySubmissions([]);
      });
    }
  }, [code, user, token, contestId]);

  useEffect(() => {
    if (contestId) {
      API.getContest(contestId).then(setContestInfo).catch(() => setContestInfo(null));
    }
  }, [contestId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!user) { setError('Vui lòng đăng nhập trước khi nộp bài.'); return; }
    if (cooldown > 0) {
      setError(`Thao tác quá nhanh! Vui lòng chờ ${cooldown}s trước khi nộp bài tiếp.`);
      return;
    }
    setSubmitting(true); setError(''); setResult(null);
    try {
      const fd = new FormData();
      if (desc) fd.append('description', desc);
      if (contestId) fd.append('contest_id', contestId);
      if (submitMode === 'file') {
        const fileErr = validateFile(file);
        if (fileErr) { setError(fileErr); setSubmitting(false); return; }
        fd.append('file', file);
      } else {
        if (!text.trim()) { setError('Nội dung dự đoán đang trống.'); setSubmitting(false); return; }
        fd.append('text', text);
      }
      const res = await API.submitProblem(code, fd, token);
      setResult(res);
      setCooldown(10); // Khởi động 10s cooldown
      setActiveTab('mysubmissions');
      API.mySubmissions(code, token).then(setMySubmissions).catch(() => {});
    } catch (err) {
      const msg = err.message || 'Có lỗi xảy ra khi nộp bài.';
      setError(msg);
      const match = msg.match(/(\d+)s/);
      if (match) {
        setCooldown(parseInt(match[1]));
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (!problem) {
    return (
      <div id="page-container" style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>
        Đang tải thông tin bài tập...
      </div>
    );
  }

  const tabs = [
    { id: 'statement', label: 'Đề bài' },
    { id: 'data', label: 'Dữ liệu' },
    { id: 'submit', label: 'Nộp bài' },
    { id: 'mysubmissions', label: `Bài nộp của tôi (${mySubmissions.length})` },
  ];

  return (
    <div id="page-container">
      {/* Contest Context Banner if accessing from contest */}
      {contestId && (
        <div style={{
          marginBottom: 14,
          padding: '10px 16px',
          background: 'rgba(91, 155, 213, 0.1)',
          border: '1px solid rgba(91, 155, 213, 0.35)',
          borderRadius: 4,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{
              background: '#5b9bd5',
              color: '#fff',
              padding: '2px 8px',
              borderRadius: 3,
              fontSize: '0.75rem',
              fontWeight: 700
            }}>
              KỲ THI
            </span>
            <span style={{ color: 'var(--text-primary)', fontSize: '0.88rem' }}>
              Bạn đang làm bài trong kỳ thi: <strong>{contestInfo ? contestInfo.name : `#${contestId}`}</strong>
            </span>
            <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>
              • Kết quả nộp sẽ tính vào Bảng xếp hạng kỳ thi
            </span>
          </div>
          <Link
            to={`/contests/${contestId}`}
            className="btn btn-primary"
            style={{ padding: '4px 14px', fontSize: '0.8rem', whiteSpace: 'nowrap', textDecoration: 'none' }}
          >
            ← Xem bảng xếp hạng kỳ thi
          </Link>
        </div>
      )}

      <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
        
        {/* === LEFT COLUMN: Problem Sidebar Specs & Actions === */}
        <ProblemSidebar
          problem={problem}
          meta={meta}
          user={user}
          token={token}
          onTabSelect={setActiveTab}
        />

        {/* === RIGHT COLUMN: Main Content Area & Tabs === */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="sidebox">
            
            {/* Problem Title Header */}
            <div style={{ padding: '14px 16px', background: 'var(--bg-table-header)', borderBottom: '1px solid var(--border-primary)' }}>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 4 }}>
                <Link to="/problems" style={{ color: '#5b9bd5' }}>Danh sách bài</Link> → <span style={{ fontFamily: 'monospace' }}>{problem.code}</span>
              </div>
              <h1 style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 4px 0' }}>
                {problem.name}
              </h1>
              {meta?.tagline && (
                <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                  {meta.tagline}
                </div>
              )}
            </div>

            {/* Navigation Tabs */}
            <div style={{ display: 'flex', borderBottom: '2px solid var(--border-primary)', background: 'var(--bg-secondary)', overflowX: 'auto' }}>
              {tabs.map(t => (
                <button
                  key={t.id}
                  onClick={() => setActiveTab(t.id)}
                  style={{
                    background: activeTab === t.id ? 'var(--bg-primary)' : 'transparent',
                    border: 'none',
                    borderRight: '1px solid var(--border-secondary)',
                    color: activeTab === t.id ? 'var(--text-primary)' : 'var(--text-muted)',
                    padding: '10px 18px',
                    fontSize: '0.88rem',
                    fontWeight: activeTab === t.id ? 700 : 400,
                    cursor: 'pointer',
                    borderBottom: activeTab === t.id ? '2px solid #5b9bd5' : 'none',
                    marginBottom: -2,
                    whiteSpace: 'nowrap'
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Tab Body */}
            <div style={{ padding: '18px 20px' }}>
              
              {/* === 1. STATEMENT TAB === */}
              {activeTab === 'statement' && (
                <div>
                  {meta?.image && (
                    <div style={{
                      marginBottom: 20,
                      borderRadius: 6,
                      overflow: 'hidden',
                      border: '1px solid var(--border-primary)',
                      boxShadow: '0 4px 20px rgba(0,0,0,0.4)',
                      background: '#0d1117'
                    }}>
                      <img
                        src={meta.image}
                        alt={problem.name}
                        style={{
                          width: '100%',
                          maxHeight: 380,
                          objectFit: 'contain',
                          display: 'block',
                          background: '#0a0d12'
                        }}
                      />
                    </div>
                  )}

                  <RichMarkdown content={problem.description} />

                  <div style={{ marginTop: 24, display: 'flex', gap: 12 }}>
                    <button
                      type="button"
                      onClick={() => setActiveTab('data')}
                      className="btn btn-primary"
                      style={{ padding: '8px 18px', fontSize: '0.88rem' }}
                    >
                      Xem chi tiết dữ liệu
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('submit')}
                      className="btn"
                      style={{ padding: '8px 18px', fontSize: '0.88rem' }}
                    >
                      Nộp bài dự đoán
                    </button>
                  </div>
                </div>
              )}

              {/* === 2. DATA TAB (Kaggle-Style Explorer) === */}
              {activeTab === 'data' && (
                <KaggleDataExplorer problem={problem} meta={meta} user={user} />
              )}

              {/* === 3. SUBMIT TAB === */}
              {activeTab === 'submit' && (
                <div style={{ position: 'relative' }}>
                  {result && <SubmissionResultBanner result={result} metric={problem.metric} />}

                  {/* ===== LOADING OVERLAY ===== */}
                  {submitting && (
                    <div style={{
                      position: 'absolute', inset: 0, zIndex: 10,
                      background: 'rgba(15,15,15,0.92)',
                      backdropFilter: 'blur(4px)',
                      borderRadius: 6,
                      display: 'flex', flexDirection: 'column',
                      alignItems: 'center', justifyContent: 'center',
                      gap: 24, padding: 40, minHeight: 300,
                    }}>
                      {/* Big spinner */}
                      <div style={{ position: 'relative', width: 72, height: 72 }}>
                        <div style={{
                          position: 'absolute', inset: 0,
                          border: '4px solid rgba(91,155,213,0.15)',
                          borderTopColor: '#5b9bd5',
                          borderRadius: '50%',
                          animation: 'spin 0.9s linear infinite'
                        }} />
                        <div style={{
                          position: 'absolute', inset: 10,
                          border: '3px solid rgba(0,204,102,0.15)',
                          borderTopColor: '#00cc66',
                          borderRadius: '50%',
                          animation: 'spin 1.4s linear infinite reverse'
                        }} />
                      </div>

                      {/* Title */}
                      <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#fff', marginBottom: 6 }}>
                          Đang chấm bài...
                        </div>
                        <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                          Hệ thống đang tính điểm, vui lòng đừng đóng trang
                        </div>
                      </div>

                      {/* Step indicators */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%', maxWidth: 280 }}>
                        {[
                          { icon: '1', label: 'Đang tải file lên server', done: true },
                          { icon: '2', label: 'Đang phân tích & chấm điểm', done: false, active: true },
                          { icon: '3', label: 'Cập nhật leaderboard', done: false },
                        ].map((step, i) => (
                          <div key={i} style={{
                            display: 'flex', alignItems: 'center', gap: 12,
                            padding: '8px 14px', borderRadius: 6,
                            background: step.active
                              ? 'rgba(91,155,213,0.12)'
                              : step.done
                              ? 'rgba(0,204,102,0.08)'
                              : 'rgba(255,255,255,0.03)',
                            border: `1px solid ${
                              step.active ? 'rgba(91,155,213,0.3)'
                              : step.done ? 'rgba(0,204,102,0.2)'
                              : 'rgba(255,255,255,0.06)'
                            }`,
                            transition: 'all 0.3s'
                          }}>
                            <span style={{ fontSize: '1rem' }}>
                              {step.done ? '✓' : step.active ? (
                                <span style={{
                                  display: 'inline-block',
                                  width: 14, height: 14,
                                  border: '2px solid rgba(91,155,213,0.3)',
                                  borderTopColor: '#5b9bd5',
                                  borderRadius: '50%',
                                  animation: 'spin 0.7s linear infinite',
                                  verticalAlign: 'middle'
                                }} />
                              ) : step.icon}
                            </span>
                            <span style={{
                              fontSize: '0.83rem',
                              color: step.active ? '#5b9bd5' : step.done ? '#00cc66' : 'var(--text-muted)',
                              fontWeight: step.active ? 600 : 400
                            }}>
                              {step.label}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {!user ? (
                    <div style={{ textAlign: 'center', padding: 36, color: 'var(--text-muted)' }}>
                      Vui lòng <Link to="/login" style={{ color: '#5b9bd5', fontWeight: 600 }}>đăng nhập</Link> để nộp bài.
                    </div>
                  ) : (
                    <form onSubmit={handleSubmit}>
                      <div style={{ marginBottom: 14 }}>
                        <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: 8 }}>Phương thức nộp bài:</div>
                        <div style={{ display: 'flex', gap: 16 }}>
                          {['file', 'text'].map(m => (
                            <label key={m} style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: '0.9rem', color: submitMode === m ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                              <input type="radio" name="mode" value={m} checked={submitMode === m} onChange={() => setSubmitMode(m)} />
                              {m === 'file' ? 'Upload file CSV / predictions.csv' : 'Dán trực tiếp nội dung CSV'}
                            </label>
                          ))}
                        </div>
                      </div>

                      {submitMode === 'file' ? (
                        <div style={{ marginBottom: 14 }}>
                          <div
                            onClick={() => fileRef.current?.click()}
                            style={{
                              border: `2px dashed ${file ? '#00cc66' : 'var(--border-primary)'}`,
                              borderRadius: 4,
                              padding: '30px 20px',
                              textAlign: 'center',
                              cursor: 'pointer',
                              background: file ? 'rgba(0, 204, 102, 0.04)' : 'var(--bg-table-header)',
                              color: file ? '#00cc66' : 'var(--text-muted)',
                            }}
                            onDragOver={e => e.preventDefault()}
                            onDrop={e => { e.preventDefault(); pickFile(e.dataTransfer.files[0]); }}
                          >
                            {file ? (
                              <div>
                                <div style={{ fontSize: '1rem', fontWeight: 700 }}>Đã chọn: {file.name}</div>
                                <div style={{ fontSize: '0.8rem', marginTop: 4 }}>Dung lượng: {(file.size / 1024).toFixed(1)} KB (Click để đổi file)</div>
                              </div>
                            ) : (
                              <div>
                                <div style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-primary)' }}>Kéo thả file CSV vào đây hoặc click để duyệt</div>
                                <div style={{ fontSize: '0.8rem', marginTop: 4 }}>Hỗ trợ file .csv 1 cột hoặc định dạng Kaggle 2 cột (id, prediction)</div>
                              </div>
                            )}
                          </div>
                          <input ref={fileRef} type="file" accept=".csv,.txt" style={{ display: 'none' }} onChange={e => pickFile(e.target.files[0])} />
                        </div>
                      ) : (
                        <div style={{ marginBottom: 14 }}>
                          <textarea
                            value={text}
                            onChange={e => setText(e.target.value)}
                            placeholder="Dán các giá trị dự đoán vào đây, mỗi dòng một giá trị..."
                            style={{
                              width: '100%', height: 180, background: 'var(--bg-input)', border: '1px solid var(--border-primary)',
                              color: 'var(--text-primary)', borderRadius: 4, padding: 12, fontFamily: 'monospace', fontSize: '0.85rem',
                              resize: 'vertical', outline: 'none', lineHeight: 1.5
                            }}
                          />
                        </div>
                      )}

                      <div style={{ marginBottom: 16 }}>
                        <label style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: 6 }}>
                          Mô tả mô hình (Tuỳ chọn)
                        </label>
                        <input
                          value={desc}
                          onChange={e => setDesc(e.target.value)}
                          placeholder="VD: Baseline model / Random Forest / Hyperparameter tuned..."
                          style={{
                            width: '100%', background: 'var(--bg-input)', border: '1px solid var(--border-primary)',
                            color: 'var(--text-primary)', borderRadius: 4, padding: '8px 12px', fontSize: '0.88rem', outline: 'none',
                          }}
                        />
                      </div>

                      {error && (
                        <div style={{
                          color: '#ff6666', background: 'rgba(255, 68, 68, 0.08)',
                          border: '1px solid #ff444444', borderRadius: 4, padding: '10px 14px',
                          marginBottom: 14, fontSize: '0.88rem', lineHeight: 1.5
                        }}>
                          {error}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={submitting || cooldown > 0 || (submitMode === 'file' ? !file : !text.trim())}
                        className="btn btn-primary"
                        style={{
                          minWidth: 180, padding: '9px 20px', fontSize: '0.9rem', fontWeight: 700,
                          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                          opacity: (submitting || cooldown > 0) ? 0.75 : 1, transition: 'all 0.2s',
                          cursor: (submitting || cooldown > 0) ? 'not-allowed' : 'pointer'
                        }}
                      >
                        {submitting ? (
                          <>
                            <span style={{
                              width: 16, height: 16, border: '2px solid rgba(255,255,255,0.3)',
                              borderTopColor: '#fff', borderRadius: '50%',
                              display: 'inline-block',
                              animation: 'spin 0.7s linear infinite'
                            }} />
                            Đang xử lý...
                          </>
                        ) : cooldown > 0 ? (
                          `Vui lòng chờ (${cooldown}s)...`
                        ) : (
                          'Nộp bài dự đoán'
                        )}
                      </button>

                      {cooldown > 0 && (
                        <div style={{
                          marginTop: 10, fontSize: '0.85rem', color: '#f5a623',
                          display: 'flex', alignItems: 'center', gap: 6
                        }}>
                          <span>⏳</span>
                          <span>Hệ thống áp dụng giới hạn giãn cách. Vui lòng chờ <b>{cooldown}s</b> trước khi nộp lần tiếp theo.</span>
                        </div>
                      )}
                    </form>
                  )}
                </div>
              )}

              {/* === 4. MY SUBMISSIONS TAB === */}
              {activeTab === 'mysubmissions' && (
                <div>
                  {mySubmissions.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: 36, color: 'var(--text-muted)' }}>
                      {user ? 'Bạn chưa nộp bài nào cho bài tập này.' : <><Link to="/login" style={{ color: '#5b9bd5' }}>Đăng nhập</Link> để xem lịch sử nộp bài.</>}
                    </div>
                  ) : (
                    <table className="table striped">
                      <thead>
                        <tr>
                          <th style={{ width: 60 }}>#</th>
                          <th>Mô tả mô hình</th>
                          <th style={{ textAlign: 'center' }}>Điểm Public</th>
                          <th style={{ textAlign: 'center' }}>Mức đánh giá</th>
                          <th style={{ textAlign: 'right' }}>Thời gian nộp</th>
                          <th style={{ textAlign: 'center', width: 140 }}>Thao tác</th>
                        </tr>
                      </thead>
                      <tbody>
                        {mySubmissions.map((s) => {
                          const sl = getScoreLevel(s.public_score, problem.metric);
                          const downloadUrl = API.getSubmissionDownloadUrl(s.id, token);
                          return (
                            <tr key={s.id}>
                              <td style={{ fontFamily: 'monospace', color: 'var(--text-muted)' }}>#{s.id}</td>
                              <td style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>{s.description || '—'}</td>
                              <td style={{ textAlign: 'center', fontFamily: 'monospace', fontWeight: 700, fontSize: '0.98rem', color: sl.color }}>
                                {formatScore(s.public_score, problem.metric)}
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <span style={{
                                  fontSize: '0.75rem',
                                  padding: '2px 8px',
                                  borderRadius: 3,
                                  background: `${sl.color}22`,
                                  color: sl.color,
                                  fontWeight: 600,
                                  border: `1px solid ${sl.color}44`
                                }}>
                                  {sl.label}
                                </span>
                              </td>
                              <td style={{ textAlign: 'right', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                                {timeAgo(s.created_at)}
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <div style={{ display: 'flex', gap: 6, justifyContent: 'center', alignItems: 'center' }}>
                                  <button
                                    type="button"
                                    onClick={() => openPreview(s)}
                                    className="btn"
                                    title="Xem trước nội dung dự đoán"
                                    style={{ padding: '2px 8px', fontSize: '0.75rem' }}
                                  >
                                    Xem
                                  </button>
                                  <a
                                    href={downloadUrl}
                                    download
                                    className="btn btn-primary"
                                    title="Tải về file CSV kết quả bài nộp"
                                    style={{ padding: '2px 8px', fontSize: '0.75rem', textDecoration: 'none' }}
                                  >
                                    Tải CSV
                                  </a>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Submission Preview Modal */}
      {previewSub && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.7)',
          backdropFilter: 'blur(3px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: 16
        }}>
          <div style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-primary)',
            borderRadius: 6,
            width: '100%',
            maxWidth: 620,
            maxHeight: '85vh',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: '0 12px 36px var(--shadow-dropdown)'
          }}>
            <div style={{
              padding: '12px 16px',
              borderBottom: '1px solid var(--border-primary)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1rem', color: 'var(--text-primary)' }}>
                  Chi tiết bài nộp #{previewSub.id} ({problem?.code})
                </h3>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 2 }}>
                  Mô tả: {previewSub.description || 'Không có mô tả'} • Điểm: {formatScore(previewSub.public_score, problem?.metric)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewSub(null)}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '1.2rem', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            <div style={{ padding: 16, overflowY: 'auto', flex: 1 }}>
              {previewLoading ? (
                <div style={{ textAlign: 'center', padding: 30, color: 'var(--text-muted)' }}>Đang đọc file bài nộp...</div>
              ) : previewError ? (
                <div style={{ color: '#ff4444', padding: 12, background: 'rgba(255,68,68,0.1)', borderRadius: 4 }}>
                  {previewError}
                </div>
              ) : previewData ? (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    <span>Tổng số dòng: <strong>{previewData.total_lines}</strong> dòng</span>
                    <span>Hiển thị 30 dòng đầu tiên</span>
                  </div>
                  <pre style={{
                    background: 'var(--bg-code, #141414)',
                    border: '1px solid var(--border-primary)',
                    borderRadius: 4,
                    padding: '10px 12px',
                    fontSize: '0.82rem',
                    fontFamily: 'monospace',
                    maxHeight: 320,
                    overflowY: 'auto',
                    lineHeight: 1.5,
                    color: '#dcdcdc'
                  }}>
                    {previewData.preview_lines.map((line, idx) => (
                      <div key={idx} style={{ display: 'flex', gap: 12 }}>
                        <span style={{ width: 28, color: '#666', textAlign: 'right', userSelect: 'none' }}>{idx + 1}</span>
                        <span>{line}</span>
                      </div>
                    ))}
                  </pre>
                  {previewData.is_truncated && (
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 6, fontStyle: 'italic' }}>
                      (File còn tiếp {previewData.total_lines - 30} dòng nữa...)
                    </div>
                  )}
                </div>
              ) : null}
            </div>

            <div style={{
              padding: '10px 16px',
              borderTop: '1px solid var(--border-primary)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: 'var(--bg-table-header)'
            }}>
              <button
                type="button"
                onClick={() => setPreviewSub(null)}
                className="btn"
                style={{ padding: '6px 14px', fontSize: '0.85rem' }}
              >
                Đóng
              </button>
              <a
                href={API.getSubmissionDownloadUrl(previewSub.id, token)}
                download
                className="btn btn-primary"
                style={{ padding: '6px 14px', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: 6, textDecoration: 'none' }}
              >
                Tải file CSV
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
