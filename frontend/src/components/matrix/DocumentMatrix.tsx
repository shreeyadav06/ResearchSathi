import React, { useState, useMemo } from 'react';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { DocumentMatrixItem } from '../../types/workspace';
import { 
  Table, 
  ExternalLink, 
  FileText, 
  Search, 
  CheckCircle2, 
  AlertTriangle, 
  HelpCircle, 
  XCircle,
  Filter
} from 'lucide-react';

const mockMatrixData: DocumentMatrixItem[] = [
  {
    id: 'doc-101',
    title: 'Cross-Lingual Representation Learning for Multilingual Scientific Literature',
    authors: 'Dr. Elena Rostova & K. Lindqvist',
    year: 2026,
    doi: '10.1145/3618480.3624012',
    keyFindings: 'Parameter-efficient cross-lingual alignment retains 91.4% semantic fidelity. 8-bit quantization decreases latency by 62.4% with <0.7% accuracy degradation.',
    methodology: 'Dual-encoder architecture with InfoNCE contrastive objective across 4.2M scientific papers.',
    citationSentiment: 'Supportive',
    sentimentScore: 0.94,
    language: 'EN / DE / FR / ES / ZH'
  },
  {
    id: 'doc-102',
    title: 'Designing with Generative AI: Co-Creation Dynamics in Multilingual Semantic Retrieval',
    authors: 'M. Vance, A. Tanaka & P. Moreau',
    year: 2025,
    doi: '10.1145/3544548.3581234',
    keyFindings: 'Interactive query reformulation increases cross-domain recall by 34%, but introduces cognitive fatigue if transparency indicators are absent.',
    methodology: 'Mixed-methods qualitative co-design study with 48 academic researchers over 6 months.',
    citationSentiment: 'Neutral',
    sentimentScore: 0.72,
    language: 'EN / JA / FR'
  },
  {
    id: 'doc-103',
    title: 'Limitations of Low-Precision Quantization in Scholarly Natural Language Inference',
    authors: 'H. Bergström & S. Chen',
    year: 2025,
    doi: '10.18653/v1/2025.acl-long.412',
    keyFindings: 'Extreme 4-bit quantization triggers severe topological distortion in non-English scientific acronyms and mathematical equations.',
    methodology: 'Systematic empirical benchmark across SciFact, PubMedQA, and Europarl benchmarks.',
    citationSentiment: 'Critical',
    sentimentScore: 0.88,
    language: 'EN / DE'
  },
  {
    id: 'doc-104',
    title: 'Automated Fact Verification in Biomedical Claims: A Comparative Evaluation',
    authors: 'T. Al-Mansoor & R. Gupta',
    year: 2024,
    doi: '10.1093/bioinformatics/btae105',
    keyFindings: 'DeBERTa-v3 large paired with dense citation retrieval achieves 88.6% macro F1 on biomedical claim refutation.',
    methodology: 'Cross-encoder NLI trained on SciFact and HealthVer with sentence-level premise extraction.',
    citationSentiment: 'Supportive',
    sentimentScore: 0.91,
    language: 'EN'
  }
];

export const DocumentMatrix: React.FC = () => {
  const { openPaperInTab, setWorkspaceMode } = useWorkspaceStore();
  const [searchTerm, setSearchTerm] = useState('');
  const [sentimentFilter, setSentimentFilter] = useState<string>('ALL');

  const filteredData = useMemo(() => {
    return mockMatrixData.filter(item => {
      const matchesSearch = 
        item.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.authors.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.keyFindings.toLowerCase().includes(searchTerm.toLowerCase());
      
      const matchesFilter = sentimentFilter === 'ALL' || item.citationSentiment === sentimentFilter;
      return matchesSearch && matchesFilter;
    });
  }, [searchTerm, sentimentFilter]);

  const getSentimentBadge = (sentiment: DocumentMatrixItem['citationSentiment']) => {
    switch (sentiment) {
      case 'Supportive':
        return (
          <span className="badge badge-success" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 8px', borderRadius: 12, fontSize: 11, fontWeight: 600, background: '#DCFCE7', color: '#166534' }}>
            <CheckCircle2 size={12} />
            Supportive
          </span>
        );
      case 'Neutral':
        return (
          <span className="badge badge-neutral" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 8px', borderRadius: 12, fontSize: 11, fontWeight: 600, background: '#F1F5F9', color: '#475569' }}>
            <HelpCircle size={12} />
            Neutral
          </span>
        );
      case 'Critical':
        return (
          <span className="badge badge-warning" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 8px', borderRadius: 12, fontSize: 11, fontWeight: 600, background: '#FEF3C7', color: '#92400E' }}>
            <AlertTriangle size={12} />
            Critical
          </span>
        );
      case 'Disputed':
        return (
          <span className="badge badge-danger" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 8px', borderRadius: 12, fontSize: 11, fontWeight: 600, background: '#FEE2E2', color: '#991B1B' }}>
            <XCircle size={12} />
            Disputed
          </span>
        );
    }
  };

  const handleOpenInReader = (item: DocumentMatrixItem) => {
    openPaperInTab({
      documentId: item.id,
      title: item.title,
      authors: item.authors,
      year: item.year,
      doi: item.doi,
      totalPages: 10,
      sections: [
        { id: `${item.id}-abs`, label: 'ABSTRACT', page: 1 },
        { id: `${item.id}-method`, label: 'METHODOLOGY', page: 2 },
        { id: `${item.id}-results`, label: 'RESULTS', page: 4 }
      ]
    });
    setWorkspaceMode('split');
  };

  return (
    <div className="document-matrix-container" style={{ padding: '24px 32px', height: '100%', overflowY: 'auto', background: '#FAFAFA' }}>
      {/* Top Header Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Table size={20} color="#E8432A" />
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: '#1E293B', letterSpacing: '-0.02em' }}>
              Central Document Synthesis Matrix
            </h2>
          </div>
          <p style={{ margin: '4px 0 0 0', fontSize: 13, color: '#64748B' }}>
            Structured cross-literature synthesis across {mockMatrixData.length} indexed scientific publications.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <button 
            className="matrix-action-btn"
            onClick={() => setWorkspaceMode('split')}
            style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 8, border: '1px solid #E2E8F0', background: '#FFFFFF', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', color: '#1E293B' }}
          >
            <FileText size={14} />
            Return to Split Workspace
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 20, alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: 1, maxWidth: 400 }}>
          <Search size={14} color="#94A3B8" style={{ position: 'absolute', left: 12, top: 11 }} />
          <input
            type="text"
            placeholder="Search authors, findings, or methodology..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{ width: '100%', padding: '8px 12px 8px 34px', borderRadius: 8, border: '1px solid #CBD5E1', fontSize: 13, outline: 'none', background: '#FFFFFF' }}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Filter size={14} color="#64748B" />
          <span style={{ fontSize: 12, color: '#64748B', fontWeight: 500 }}>Sentiment:</span>
          {['ALL', 'Supportive', 'Neutral', 'Critical'].map(cat => (
            <button
              key={cat}
              onClick={() => setSentimentFilter(cat)}
              style={{
                padding: '4px 10px',
                borderRadius: 6,
                border: '1px solid',
                borderColor: sentimentFilter === cat ? '#E8432A' : '#E2E8F0',
                background: sentimentFilter === cat ? '#FFF5F3' : '#FFFFFF',
                color: sentimentFilter === cat ? '#E8432A' : '#64748B',
                fontSize: 12,
                fontWeight: sentimentFilter === cat ? 600 : 400,
                cursor: 'pointer'
              }}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Matrix Table */}
      <div style={{ background: '#FFFFFF', borderRadius: 10, border: '1px solid #E2E8F0', overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 12.5 }}>
          <thead>
            <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', color: '#475569', fontWeight: 600, fontSize: 11.5, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              <th style={{ padding: '12px 16px', width: '22%' }}>Paper & Authors</th>
              <th style={{ padding: '12px 16px', width: '8%' }}>Year</th>
              <th style={{ padding: '12px 16px', width: '32%' }}>Key Findings</th>
              <th style={{ padding: '12px 16px', width: '22%' }}>Methodology</th>
              <th style={{ padding: '12px 16px', width: '10%' }}>Citation Sentiment</th>
              <th style={{ padding: '12px 16px', width: '6%', textAlign: 'center' }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {filteredData.map((row) => (
              <tr key={row.id} style={{ borderBottom: '1px solid #F1F5F9', verticalAlign: 'top' }}>
                <td style={{ padding: '14px 16px' }}>
                  <div style={{ fontWeight: 600, color: '#0F172A', marginBottom: 4 }}>{row.title}</div>
                  <div style={{ fontSize: 11.5, color: '#64748B' }}>{row.authors}</div>
                  <div style={{ fontSize: 10.5, color: '#94A3B8', marginTop: 4 }}>DOI: {row.doi}</div>
                </td>
                <td style={{ padding: '14px 16px', color: '#475569', fontWeight: 500 }}>
                  {row.year}
                </td>
                <td style={{ padding: '14px 16px', color: '#334155', lineHeight: 1.5 }}>
                  {row.keyFindings}
                </td>
                <td style={{ padding: '14px 16px', color: '#475569', lineHeight: 1.5 }}>
                  {row.methodology}
                </td>
                <td style={{ padding: '14px 16px' }}>
                  {getSentimentBadge(row.citationSentiment)}
                </td>
                <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                  <button
                    onClick={() => handleOpenInReader(row)}
                    title="Open in Multi-Tab PDF Reader"
                    style={{
                      background: '#FFF1EE',
                      border: '1px solid #FCD9D4',
                      color: '#E8432A',
                      padding: '6px 8px',
                      borderRadius: 6,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      fontSize: 11,
                      fontWeight: 600
                    }}
                  >
                    <ExternalLink size={12} />
                    Read
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
