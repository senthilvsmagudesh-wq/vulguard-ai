/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  ShieldAlert, 
  Search, 
  History, 
  Settings, 
  LogOut, 
  AlertTriangle, 
  CheckCircle, 
  XCircle, 
  Download, 
  Play, 
  Loader2,
  Lock,
  Globe,
  FileText,
  Terminal,
  ChevronRight,
  User,
  Activity,
  Zap,
  Cpu,
  Trash2,
  Filter,
  Upload,
  LayoutDashboard,
  Shield,
  BarChart3,
  PieChart as PieChartIcon,
  TrendingUp
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  Legend
} from 'recharts';
import * as d3 from 'd3';
import * as topojson from 'topojson-client';

// --- Types ---
interface User {
  id: number;
  email: string;
}

interface Scan {
  id: number;
  target_url: string;
  vulnerability_types: string;
  status: 'scanning' | 'completed' | 'failed';
  risk_score: 'Low' | 'Medium' | 'High' | 'Critical' | 'N/A';
  report_json: string;
  created_at: string;
  usage_count?: number;
}

interface Finding {
  type: string;
  severity: 'Low' | 'Medium' | 'High' | 'Critical';
  description: string;
}

interface Report {
  targetUrl: string;
  timestamp: string;
  findings: Finding[];
  logs: string[];
}

// --- Components ---

const Button = ({ children, className = '', variant = 'primary', ...props }: any) => {
  const variants: any = {
    primary: 'bg-emerald-600 hover:bg-emerald-500 text-black shadow-[0_0_15px_rgba(16,185,129,0.3)]',
    secondary: 'bg-zinc-900 hover:bg-zinc-800 text-emerald-500 border border-emerald-500/30',
    outline: 'border border-emerald-500/30 hover:border-emerald-500 text-emerald-500 bg-black/40',
    danger: 'bg-red-900/20 hover:bg-red-900/40 text-red-500 border border-red-500/30',
  };
  return (
    <button 
      className={`px-4 py-2 rounded-none font-mono uppercase tracking-tighter transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed active:scale-95 ${variants[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
};

const Input = ({ className = '', ...props }: any) => (
  <div className="relative group">
    <div className="absolute -left-3 top-1/2 -translate-y-1/2 text-emerald-500 font-mono opacity-50 group-focus-within:opacity-100 transition-opacity">{'>'}</div>
    <input 
      className={`w-full bg-black border border-emerald-500/20 rounded-none px-4 py-2 text-emerald-400 font-mono placeholder:text-emerald-900 focus:outline-none focus:border-emerald-500/60 focus:ring-1 focus:ring-emerald-500/20 transition-all ${className}`}
      {...props}
    />
  </div>
);

const Card = ({ children, className = '', title }: any) => (
  <div className={`bg-black border border-emerald-500/20 rounded-none relative overflow-hidden group shadow-[0_0_30px_rgba(0,0,0,0.5)] ${className}`}>
    {title && (
      <div className="bg-emerald-500/10 border-b border-emerald-500/20 px-4 py-1.5 flex items-center justify-between">
        <span className="text-[10px] font-mono text-emerald-500 uppercase tracking-widest">{title}</span>
        <div className="flex gap-1.5">
          <div className="w-1.5 h-1.5 rounded-full bg-emerald-900" />
          <div className="w-1.5 h-1.5 rounded-full bg-emerald-900" />
          <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
        </div>
      </div>
    )}
    <div className="p-6">
      {children}
    </div>
    <div className="absolute bottom-0 right-0 w-4 h-4 border-r-2 border-b-2 border-emerald-500/20" />
  </div>
);

const Badge = ({ children, severity }: { children: React.ReactNode, severity: string }) => {
  const colors: any = {
    Low: 'bg-blue-500/5 text-blue-500 border-blue-500/20',
    Medium: 'bg-yellow-500/5 text-yellow-500 border-yellow-500/20',
    High: 'bg-orange-500/5 text-orange-500 border-orange-500/20',
    Critical: 'bg-red-500/5 text-red-500 border-red-500/20',
    'N/A': 'bg-zinc-500/5 text-zinc-500 border-zinc-500/20',
  };
  return (
    <span className={`px-2 py-0.5 rounded-none text-[10px] font-mono border ${colors[severity] || colors['N/A']}`}>
      [{children}]
    </span>
  );
};

const StatusBadge = ({ status }: { status: string }) => {
  const configs: any = {
    completed: {
      color: 'text-emerald-500 border-emerald-500/20',
      icon: <CheckCircle className="w-3 h-3" />,
      text: 'SUCCESS'
    },
    scanning: {
      color: 'text-blue-500 border-blue-500/20',
      icon: <Loader2 className="w-3 h-3 animate-spin" />,
      text: 'RUNNING'
    },
    failed: {
      color: 'text-red-500 border-red-500/20',
      icon: <XCircle className="w-3 h-3" />,
      text: 'FAILED'
    }
  };
  const config = configs[status] || configs.failed;
  return (
    <span className={`flex items-center gap-1.5 px-2 py-0.5 rounded-none text-[9px] font-mono border uppercase tracking-tighter ${config.color}`}>
      {config.icon}
      {config.text}
    </span>
  );
};

const WorldMap = ({ scans }: { scans: Scan[] }) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const handleResize = () => {
      if (svgRef.current?.parentElement) {
        setDimensions({
          width: svgRef.current.parentElement.clientWidth,
          height: svgRef.current.parentElement.clientHeight
        });
      }
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (!svgRef.current || dimensions.width === 0) return;

    const svg = d3.select(svgRef.current);
    svg.selectAll("*").remove();

    const projection = d3.geoMercator()
      .scale(dimensions.width / 6.5)
      .translate([dimensions.width / 2, dimensions.height / 1.5]);

    const path = d3.geoPath().projection(projection);

    const g = svg.append("g");

    // Load world map data
    d3.json("https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json").then((data: any) => {
      const countries = topojson.feature(data, data.objects.countries) as any;

      g.selectAll("path")
        .data(countries.features)
        .enter()
        .append("path")
        .attr("d", path)
        .attr("fill", "#10b98105")
        .attr("stroke", "#10b98120")
        .attr("stroke-width", 0.5);

      // Plot access locations
      const allLocations: any[] = [];
      scans.forEach(scan => {
        try {
          const locations = JSON.parse((scan as any).access_locations || "[]");
          allLocations.push(...locations.map((l: any) => ({ ...l, isFile: scan.target_url.startsWith('FILE:') })));
        } catch (e) {}
      });

      g.selectAll("circle")
        .data(allLocations)
        .enter()
        .append("circle")
        .attr("cx", d => projection([d.lng, d.lat])?.[0] || 0)
        .attr("cy", d => projection([d.lng, d.lat])?.[1] || 0)
        .attr("r", d => Math.sqrt(d.count) * 0.5 + 2)
        .attr("fill", d => d.isFile ? "#a855f7" : "#10b981")
        .attr("opacity", 0.6)
        .append("title")
        .text(d => `Access Hits: ${d.count}`);
    });

  }, [dimensions, scans]);

  return (
    <div className="w-full h-full min-h-[300px] relative">
      <svg ref={svgRef} className="w-full h-full" />
      <div className="absolute bottom-4 left-4 flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-emerald-500" />
          <span className="text-[8px] text-emerald-900 uppercase font-bold">URL_ACCESS_ORIGIN</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-purple-500" />
          <span className="text-[8px] text-emerald-900 uppercase font-bold">FILE_ACCESS_ORIGIN</span>
        </div>
      </div>
    </div>
  );
};

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(localStorage.getItem('token'));
  const [view, setView] = useState<'auth' | 'dashboard' | 'scanner' | 'filescan' | 'history' | 'report'>('auth');
  const [scans, setScans] = useState<Scan[]>([]);
  const [selectedScan, setSelectedScan] = useState<Scan | null>(null);
  const [loading, setLoading] = useState(false);
  
  // Filtering State
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [riskFilter, setRiskFilter] = useState<string>('all');

  // File Scan State
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Scan State
  const [targetUrl, setTargetUrl] = useState('');
  const [selectedTypes, setSelectedTypes] = useState<string[]>(['https', 'headers', 'bruteforce', 'sqli', 'xss', 'ports', 'dns']);

  // Chart Data Processing
  const getTrendData = () => {
    const dailyData: any = {};
    scans.forEach(scan => {
      const date = new Date(scan.created_at).toLocaleDateString();
      if (!dailyData[date]) dailyData[date] = 0;
      try {
        const report = JSON.parse(scan.report_json);
        dailyData[date] += report.findings?.length || 0;
      } catch (e) {}
    });
    return Object.entries(dailyData).map(([name, findings]) => ({ name, findings })).reverse().slice(-7);
  };

  const getRiskData = () => {
    const counts: any = { Low: 0, Medium: 0, High: 0, Critical: 0 };
    scans.forEach(scan => {
      if (counts[scan.risk_score] !== undefined) counts[scan.risk_score]++;
    });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  };

  const getSuccessData = () => {
    const counts: any = { completed: 0, failed: 0, scanning: 0 };
    scans.forEach(scan => {
      if (counts[scan.status] !== undefined) counts[scan.status]++;
    });
    return [
      { name: 'SUCCESS', value: counts.completed, color: '#10b981' },
      { name: 'FAILED', value: counts.failed, color: '#ef4444' },
      { name: 'RUNNING', value: counts.scanning, color: '#3b82f6' }
    ];
  };

  const getScannerThreatData = () => {
    const data = [
      { name: 'URL_SCAN', threats: 0, count: 0 },
      { name: 'FILE_SCAN', threats: 0, count: 0 }
    ];
    
    scans.forEach(scan => {
      const isFile = scan.target_url.startsWith('FILE:');
      const idx = isFile ? 1 : 0;
      try {
        const report = JSON.parse(scan.report_json);
        data[idx].threats += report.findings?.length || 0;
        data[idx].count++;
      } catch (e) {}
    });
    
    return data.map(d => ({
      ...d,
      avg_threats: d.count > 0 ? Math.round((d.threats / d.count) * 10) / 10 : 0
    }));
  };

  const getWorldwideAccessCount = () => {
    return scans.reduce((acc, scan) => acc + (scan.usage_count || 0), 0);
  };

  useEffect(() => {
    if (token) {
      fetchScans();
      setView('dashboard');
    }
  }, [token]);

  const fetchScans = async () => {
    try {
      const res = await fetch('/api/scans', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setScans(data);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const endpoint = authMode === 'login' ? '/api/auth/login' : '/api/auth/register';
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      if (res.ok) {
        if (authMode === 'login') {
          localStorage.setItem('token', data.token);
          setToken(data.token);
          setUser(data.user);
        } else {
          setAuthMode('login');
          alert('Registration successful! Please login.');
        }
      } else {
        alert(data.error || 'Authentication failed');
      }
    } catch (e) {
      alert('Connection error');
    } finally {
      setLoading(false);
    }
  };

  const startScan = async () => {
    if (!targetUrl) return alert('Please enter a target URL');
    setLoading(true);
    try {
      const res = await fetch('/api/scans/start', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ targetUrl, vulnerabilityTypes: selectedTypes })
      });
      if (res.ok) {
        setTargetUrl('');
        fetchScans();
        setView('history');
      }
    } catch (e) {
      alert('Failed to start scan');
    } finally {
      setLoading(false);
    }
  };

  const startFileScan = async () => {
    if (!selectedFile) return alert('Please select a file');
    setLoading(true);
    const formData = new FormData();
    formData.append('file', selectedFile);

    try {
      const res = await fetch('/api/scans/file', {
        method: 'POST',
        headers: { 
          Authorization: `Bearer ${token}`
        },
        body: formData
      });
      if (res.ok) {
        setSelectedFile(null);
        fetchScans();
        setView('history');
      }
    } catch (e) {
      alert('Failed to start file scan');
    } finally {
      setLoading(false);
    }
  };

  const deleteScan = async (id: number) => {
    if (!confirm('Are you sure you want to delete this log entry?')) return;
    try {
      const res = await fetch(`/api/scans/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        fetchScans();
      }
    } catch (e) {
      alert('Failed to delete scan');
    }
  };

  const cancelScan = async (id: number) => {
    if (!confirm('Terminate active assessment?')) return;
    try {
      const res = await fetch(`/api/scans/cancel/${id}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        fetchScans();
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to cancel scan');
      }
    } catch (e) {
      alert('Failed to send cancellation signal');
    }
  };

  const downloadPDF = (scan: Scan) => {
    const report: Report = JSON.parse(scan.report_json);
    const doc = new jsPDF();
    
    doc.setFontSize(20);
    doc.text('VulGuard Security Report', 14, 22);
    
    doc.setFontSize(12);
    doc.text(`Target: ${scan.target_url}`, 14, 32);
    doc.text(`Date: ${new Date(scan.created_at).toLocaleString()}`, 14, 40);
    doc.text(`Risk Score: ${scan.risk_score}`, 14, 48);

    const tableData = report.findings.map(f => [f.type, f.severity, f.description]);
    (doc as any).autoTable({
      startY: 55,
      head: [['Vulnerability', 'Severity', 'Description']],
      body: tableData,
    });

    doc.save(`VulGuard_Report_${scan.id}.pdf`);
  };

  const downloadJSON = (scan: Scan) => {
    const blob = new Blob([scan.report_json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `VulGuard_Report_${scan.id}.json`;
    a.click();
  };

  const downloadAllScansJSON = () => {
    const allData = scans.map(scan => {
      let report = {};
      try {
        report = JSON.parse(scan.report_json);
      } catch (e) {}
      return { ...scan, report };
    });
    const blob = new Blob([JSON.stringify(allData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `VulGuard_Full_Archive_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
  };

  const logout = () => {
    localStorage.removeItem('token');
    setToken(null);
    setUser(null);
    setView('auth');
  };

  if (view === 'auth') {
    return (
      <div className="min-h-screen bg-black text-emerald-500 flex items-center justify-center p-4 font-mono relative overflow-hidden">
        {/* Cyber Grid Background */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#10b98108_1px,transparent_1px),linear-gradient(to_bottom,#10b98108_1px,transparent_1px)] bg-[size:30px_30px]" />
        
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-0 left-0 w-full h-full bg-gradient-to-b from-emerald-500/5 via-transparent to-emerald-500/5" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-emerald-500/5 blur-[150px] rounded-full" />
        </div>

        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md relative z-10"
        >
          <div className="flex flex-col items-center mb-10">
            <div className="relative group">
              <div className="absolute inset-0 bg-emerald-500/20 blur-2xl rounded-full group-hover:bg-emerald-500/40 transition-all" />
              <div className="w-24 h-24 bg-black rounded-none flex items-center justify-center mb-6 border-2 border-emerald-500 relative z-10 shadow-[0_0_20px_rgba(16,185,129,0.4)]">
                <div className="absolute top-0 left-0 w-full h-1 bg-emerald-500/20" />
                <Terminal className="w-12 h-12 text-emerald-500" />
                <div className="absolute -bottom-2 -right-2 bg-emerald-500 text-black px-1.5 py-0.5 text-[10px] font-black">v2.0</div>
              </div>
            </div>
            <h1 className="text-5xl font-black tracking-tighter text-emerald-500 mb-2 drop-shadow-[0_0_10px_rgba(16,185,129,0.5)] font-display glitch-text">VULGUARD_</h1>
            <div className="flex items-center gap-4">
              <div className="h-[1px] w-12 bg-emerald-900" />
              <p className="text-emerald-700 text-[10px] uppercase font-bold tracking-[0.5em]">Root Access Required</p>
              <div className="h-[1px] w-12 bg-emerald-900" />
            </div>
          </div>

          <Card title="TERMINAL_AUTH_v2.0" className="bg-black/80 backdrop-blur-md border-emerald-500/40">
            <form onSubmit={handleAuth} className="space-y-6">
              <div className="space-y-2">
                <label className="block text-[10px] font-bold text-emerald-700 uppercase tracking-widest">User_Identity</label>
                <Input 
                  type="email" 
                  value={email} 
                  onChange={(e: any) => setEmail(e.target.value)} 
                  placeholder="root@vulguard.io"
                  required
                />
              </div>
              <div className="space-y-2">
                <label className="block text-[10px] font-bold text-emerald-700 uppercase tracking-widest">Access_Key</label>
                <Input 
                  type="password" 
                  value={password} 
                  onChange={(e: any) => setPassword(e.target.value)} 
                  placeholder="************"
                  required
                />
              </div>
              <Button type="submit" className="w-full py-4 text-lg" disabled={loading}>
                {loading ? <Loader2 className="w-6 h-6 animate-spin" /> : (authMode === 'login' ? 'INITIALIZE_SESSION' : 'REGISTER_OPERATOR')}
              </Button>
            </form>

            <div className="mt-8 pt-6 border-t border-emerald-900/50 text-center">
              <button 
                onClick={() => setAuthMode(authMode === 'login' ? 'register' : 'login')}
                className="text-[10px] text-emerald-700 hover:text-emerald-400 transition-colors uppercase tracking-widest font-bold"
              >
                {authMode === 'login' ? "[ Create_New_Profile ]" : "[ Return_To_Login ]"}
              </button>
            </div>
          </Card>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black text-emerald-500 font-mono flex flex-col md:flex-row relative overflow-hidden">
      {/* Cyber Grid Background */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#10b98105_1px,transparent_1px),linear-gradient(to_bottom,#10b98105_1px,transparent_1px)] bg-[size:50px_50px] pointer-events-none" />
      
      {/* Sidebar */}
      <aside className="w-full md:w-64 border-b md:border-b-0 md:border-r border-emerald-500/10 flex flex-col p-4 bg-black relative z-10">
        <div className="flex items-center justify-between md:justify-start gap-3 mb-8 md:mb-12 px-2">
          <div className="flex items-center gap-3">
            <div className="relative">
              <div className="w-10 h-10 border-2 border-emerald-500 flex items-center justify-center bg-emerald-500/5">
                <Terminal className="w-6 h-6 text-emerald-500" />
              </div>
              <div className="absolute -top-1 -right-1 w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
            </div>
            <span className="text-2xl font-black tracking-tighter italic text-emerald-500 font-display">VULGUARD</span>
          </div>
          <button 
            onClick={logout}
            className="md:hidden p-2 text-red-900 hover:text-red-500 transition-colors"
            title="Logout"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex md:flex-col gap-1 overflow-x-auto md:overflow-x-visible pb-4 md:pb-0">
          <button 
            onClick={() => setView('dashboard')}
            className={`flex-1 md:w-full flex items-center gap-3 px-4 py-3 transition-all whitespace-nowrap ${view === 'dashboard' ? 'bg-emerald-500/10 text-emerald-400 border-b-2 md:border-b-0 md:border-l-2 border-emerald-500' : 'text-emerald-900 hover:text-emerald-500 hover:bg-emerald-500/5'}`}
          >
            <LayoutDashboard className="w-4 h-4" />
            <span className="text-[10px] font-bold uppercase tracking-widest">Dashboard</span>
          </button>
          <button 
            onClick={() => setView('scanner')}
            className={`flex-1 md:w-full flex items-center gap-3 px-4 py-3 transition-all whitespace-nowrap ${view === 'scanner' ? 'bg-emerald-500/10 text-emerald-400 border-b-2 md:border-b-0 md:border-l-2 border-emerald-500' : 'text-emerald-900 hover:text-emerald-500 hover:bg-emerald-500/5'}`}
          >
            <Search className="w-4 h-4" />
            <span className="text-[10px] font-bold uppercase tracking-widest">URL_Scanner</span>
          </button>
          <button 
            onClick={() => setView('filescan')}
            className={`flex-1 md:w-full flex items-center gap-3 px-4 py-3 transition-all whitespace-nowrap ${view === 'filescan' ? 'bg-emerald-500/10 text-emerald-400 border-b-2 md:border-b-0 md:border-l-2 border-emerald-500' : 'text-emerald-900 hover:text-emerald-500 hover:bg-emerald-500/5'}`}
          >
            <Upload className="w-4 h-4" />
            <span className="text-[10px] font-bold uppercase tracking-widest">File_Scanner</span>
          </button>
          <button 
            onClick={() => { setView('history'); fetchScans(); }}
            className={`flex-1 md:w-full flex items-center gap-3 px-4 py-3 transition-all whitespace-nowrap ${view === 'history' ? 'bg-emerald-500/10 text-emerald-400 border-b-2 md:border-b-0 md:border-l-2 border-emerald-500' : 'text-emerald-900 hover:text-emerald-500 hover:bg-emerald-500/5'}`}
          >
            <History className="w-4 h-4" />
            <span className="text-[10px] font-bold uppercase tracking-widest">Archive_Logs</span>
          </button>
        </nav>

        <div className="hidden md:block mt-auto pt-6 border-t border-emerald-900/30">
          <div className="flex items-center gap-3 px-4 py-3 mb-4 bg-emerald-500/5 border border-emerald-500/10">
            <div className="w-8 h-8 rounded-none bg-emerald-500/20 flex items-center justify-center border border-emerald-500/30">
              <User className="w-4 h-4 text-emerald-500" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[10px] font-bold truncate text-emerald-400">{user?.email}</p>
              <p className="text-[8px] text-emerald-700 uppercase tracking-[0.2em]">Level_0_Admin</p>
            </div>
          </div>
          <button 
            onClick={logout}
            className="w-full flex items-center gap-3 px-4 py-3 text-red-900 hover:text-red-500 hover:bg-red-500/5 transition-all uppercase text-[10px] font-bold tracking-widest"
          >
            <LogOut className="w-4 h-4" />
            <span>Terminate_Session</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto p-4 md:p-8 lg:p-12 relative z-10">
        <AnimatePresence mode="wait">
          {view === 'dashboard' && (
            <motion.div 
              key="dashboard"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="max-w-7xl mx-auto space-y-10"
            >
              <header className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                  <div className="flex items-center gap-3 mb-2">
                    <h2 className="text-4xl font-black tracking-tighter text-emerald-500 font-display">COMMAND_CENTER</h2>
                    <Badge severity="Low">v2.0_STABLE</Badge>
                  </div>
                  <p className="text-emerald-800 text-xs font-mono uppercase tracking-[0.3em]">Welcome back, <span className="text-emerald-400">{user?.email?.split('@')[0]}</span> // Real-time telemetry</p>
                </div>
                <div className="flex items-center gap-4">
                  <div className="px-4 py-2 bg-emerald-500/5 border border-emerald-500/20 rounded-none flex items-center gap-3">
                    <Activity className="w-4 h-4 text-emerald-500 animate-pulse" />
                    <span className="text-[10px] font-bold text-emerald-500 uppercase tracking-widest">System_Online</span>
                  </div>
                </div>
              </header>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-6">
                <Card className="bg-black border-emerald-500/20 p-6">
                  <div className="flex justify-between items-start mb-4">
                    <div className="p-2 bg-emerald-500/10 border border-emerald-500/20">
                      <Shield className="w-5 h-5 text-emerald-500" />
                    </div>
                    <span className="text-[10px] text-emerald-900 font-bold uppercase tracking-widest">Total_Scans</span>
                  </div>
                  <p className="text-4xl font-black text-emerald-400 tracking-tighter">{scans.length}</p>
                  <p className="text-[8px] text-emerald-800 uppercase tracking-widest mt-2">Historical_Records_Found</p>
                </Card>

                <Card className="bg-black border-emerald-500/20 p-6">
                  <div className="flex justify-between items-start mb-4">
                    <div className="p-2 bg-red-500/10 border border-red-500/20">
                      <AlertTriangle className="w-5 h-5 text-red-500" />
                    </div>
                    <span className="text-[10px] text-emerald-900 font-bold uppercase tracking-widest">High_Threats</span>
                  </div>
                  <p className="text-4xl font-black text-red-500 tracking-tighter">
                    {scans.filter(s => s.risk_score === 'High' || s.risk_score === 'Critical').length}
                  </p>
                  <p className="text-[8px] text-emerald-800 uppercase tracking-widest mt-2">Critical_Vulnerabilities</p>
                </Card>

                <Card className="bg-black border-emerald-500/20 p-6">
                  <div className="flex justify-between items-start mb-4">
                    <div className="p-2 bg-blue-500/10 border border-blue-500/20">
                      <Activity className="w-5 h-5 text-blue-500" />
                    </div>
                    <span className="text-[10px] text-emerald-900 font-bold uppercase tracking-widest">Active_Sessions</span>
                  </div>
                  <p className="text-4xl font-black text-blue-400 tracking-tighter">
                    {scans.filter(s => s.status === 'scanning').length}
                  </p>
                  <p className="text-[8px] text-emerald-800 uppercase tracking-widest mt-2">Live_Assessments</p>
                </Card>

                <Card className="bg-black border-emerald-500/20 p-6">
                  <div className="flex justify-between items-start mb-4">
                    <div className="p-2 bg-emerald-500/10 border border-emerald-500/20">
                      <BarChart3 className="w-5 h-5 text-emerald-500" />
                    </div>
                    <span className="text-[10px] text-emerald-900 font-bold uppercase tracking-widest">Health_Index</span>
                  </div>
                  <p className="text-4xl font-black text-emerald-400 tracking-tighter">98.4%</p>
                  <p className="text-[8px] text-emerald-800 uppercase tracking-widest mt-2">Infrastructure_Integrity</p>
                </Card>

                <Card className="bg-black border-emerald-500/20 p-6">
                  <div className="flex justify-between items-start mb-4">
                    <div className="p-2 bg-purple-500/10 border border-purple-500/20">
                      <Globe className="w-5 h-5 text-purple-500" />
                    </div>
                    <span className="text-[10px] text-emerald-900 font-bold uppercase tracking-widest">Global_Access</span>
                  </div>
                  <p className="text-4xl font-black text-purple-400 tracking-tighter">
                    {getWorldwideAccessCount().toLocaleString()}
                  </p>
                  <p className="text-[8px] text-emerald-800 uppercase tracking-widest mt-2">Worldwide_Telemetry_Hits</p>
                </Card>
              </div>

              {/* Charts Section */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card title="WORLDWIDE_THREAT_TELEMETRY_MAP" className="bg-black/40 border-emerald-500/20 h-[400px] lg:col-span-2">
                  <WorldMap scans={scans} />
                </Card>

                <Card title="THREAT_COMPARISON_BY_SCANNER" className="bg-black/40 border-emerald-500/20 h-[300px] md:h-[350px]">
                  <div className="h-full w-full pt-4">
                    <ResponsiveContainer width="100%" height="85%">
                      <BarChart data={getScannerThreatData()}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#10b98110" vertical={false} />
                        <XAxis dataKey="name" stroke="#10b98140" fontSize={10} tickLine={false} axisLine={false} />
                        <YAxis stroke="#10b98140" fontSize={10} tickLine={false} axisLine={false} />
                        <Tooltip 
                          cursor={{ fill: '#10b98105' }}
                          contentStyle={{ backgroundColor: '#000', border: '1px solid #10b98140', fontSize: '10px' }}
                        />
                        <Legend wrapperStyle={{ fontSize: '10px', paddingTop: '10px' }} />
                        <Bar name="TOTAL_THREATS" dataKey="threats" fill="#10b981" radius={[2, 2, 0, 0]} />
                        <Bar name="AVG_THREATS_PER_SCAN" dataKey="avg_threats" fill="#3b82f6" radius={[2, 2, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Card>

                <Card title="VULNERABILITY_TREND_ANALYSIS" className="bg-black/40 border-emerald-500/20 h-[300px] md:h-[350px]">
                  <div className="h-full w-full pt-4">
                    <ResponsiveContainer width="100%" height="85%">
                      <LineChart data={getTrendData()}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#10b98110" vertical={false} />
                        <XAxis 
                          dataKey="name" 
                          stroke="#10b98140" 
                          fontSize={10} 
                          tickLine={false}
                          axisLine={false}
                          minTickGap={30}
                        />
                        <YAxis 
                          stroke="#10b98140" 
                          fontSize={10} 
                          tickLine={false}
                          axisLine={false}
                        />
                        <Tooltip 
                          contentStyle={{ backgroundColor: '#000', border: '1px solid #10b98140', fontSize: '10px' }}
                          itemStyle={{ color: '#10b981' }}
                        />
                        <Line 
                          type="monotone" 
                          dataKey="findings" 
                          stroke="#10b981" 
                          strokeWidth={2} 
                          dot={{ fill: '#10b981', r: 4 }}
                          activeDot={{ r: 6, stroke: '#10b981', strokeWidth: 2, fill: '#000' }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </Card>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <Card title="RISK_DISTRIBUTION" className="bg-black/40 border-emerald-500/20 h-[300px] md:h-[350px]">
                    <div className="h-full w-full pt-4">
                      <ResponsiveContainer width="100%" height="85%">
                        <BarChart data={getRiskData()}>
                          <XAxis dataKey="name" stroke="#10b98140" fontSize={10} tickLine={false} axisLine={false} minTickGap={10} />
                          <YAxis stroke="#10b98140" fontSize={10} tickLine={false} axisLine={false} />
                          <Tooltip 
                            cursor={{ fill: '#10b98105' }}
                            contentStyle={{ backgroundColor: '#000', border: '1px solid #10b98140', fontSize: '10px' }}
                          />
                          <Bar dataKey="value" radius={[2, 2, 0, 0]}>
                            {getRiskData().map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={
                                entry.name === 'Critical' ? '#ef4444' :
                                entry.name === 'High' ? '#f97316' :
                                entry.name === 'Medium' ? '#eab308' : '#3b82f6'
                              } />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </Card>

                  <Card title="SUCCESS_RATE_METRICS" className="bg-black/40 border-emerald-500/20 h-[300px] md:h-[350px]">
                    <div className="h-full w-full pt-4 flex flex-col items-center">
                      <ResponsiveContainer width="100%" height="70%">
                        <PieChart>
                          <Pie
                            data={getSuccessData()}
                            cx="50%"
                            cy="50%"
                            innerRadius="60%"
                            outerRadius="80%"
                            paddingAngle={5}
                            dataKey="value"
                          >
                            {getSuccessData().map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip 
                            contentStyle={{ backgroundColor: '#000', border: '1px solid #10b98140', fontSize: '10px' }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="flex flex-wrap justify-center gap-4 mt-2">
                        {getSuccessData().map((entry, index) => (
                          <div key={index} className="flex items-center gap-2">
                            <div className="w-2 h-2" style={{ backgroundColor: entry.color }} />
                            <span className="text-[8px] text-emerald-900 uppercase font-bold">{entry.name}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </Card>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
                <div className="lg:col-span-2 space-y-6">
                  <h3 className="text-[10px] font-bold text-emerald-900 uppercase tracking-[0.4em]">Recent_Activity</h3>
                  <div className="space-y-4">
                    {scans.slice(0, 5).map(scan => (
                      <div key={scan.id} className={`bg-black border p-4 flex items-center justify-between group transition-all ${
                        scan.status === 'scanning' 
                          ? 'border-blue-500/50 shadow-[0_0_15px_rgba(59,130,246,0.1)] animate-pulse' 
                          : 'border-emerald-500/10 hover:border-emerald-500/30'
                      }`}>
                        <div className="flex items-center gap-4">
                          <div className={`w-2 h-2 rounded-full ${scan.status === 'completed' ? 'bg-emerald-500' : scan.status === 'scanning' ? 'bg-blue-500 animate-pulse' : 'bg-red-500'}`} />
                          <div>
                            <p className="text-xs font-black text-emerald-400 tracking-tight truncate max-w-[200px] md:max-w-md">{scan.target_url}</p>
                            <p className="text-[8px] text-emerald-800 uppercase tracking-widest">{new Date(scan.created_at).toLocaleDateString()}</p>
                          </div>
                        </div>
                        <Button variant="outline" className="scale-75 origin-right" onClick={() => { setSelectedScan(scan); setView('report'); }}>
                          VIEW
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-6">
                  <h3 className="text-[10px] font-bold text-emerald-900 uppercase tracking-[0.4em]">Quick_Actions</h3>
                  <div className="grid grid-cols-1 gap-4">
                    <Button onClick={() => setView('scanner')} className="py-6 flex flex-col items-center gap-2">
                      <Search className="w-6 h-6" />
                      <span className="text-[10px]">NEW_URL_SCAN</span>
                    </Button>
                    <Button variant="secondary" onClick={() => setView('filescan')} className="py-6 flex flex-col items-center gap-2">
                      <Upload className="w-6 h-6" />
                      <span className="text-[10px]">NEW_FILE_SCAN</span>
                    </Button>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {view === 'scanner' && (
            <motion.div 
              key="scanner"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="max-w-4xl mx-auto"
            >
              {scans.some(s => s.status === 'scanning') && (
                <motion.div 
                  initial={{ opacity: 0, y: -20 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mb-8 p-4 bg-blue-500/10 border border-blue-500/30 flex items-center justify-between"
                >
                  <div className="flex items-center gap-3">
                    <Loader2 className="w-5 h-5 text-blue-500 animate-spin" />
                    <span className="text-[10px] font-bold text-blue-400 uppercase tracking-[0.2em]">Active_Assessment_In_Progress...</span>
                  </div>
                  <button 
                    onClick={() => { setView('history'); fetchScans(); }}
                    className="text-[10px] text-blue-500 hover:underline font-bold uppercase tracking-widest"
                  >
                    [ View_Live_Log ]
                  </button>
                </motion.div>
              )}

              <header className="mb-12 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                  <h2 className="text-3xl md:text-4xl font-black tracking-tighter mb-2 text-emerald-500 font-display">URL_SCANNER</h2>
                  <p className="text-emerald-800 text-[10px] md:text-xs font-mono uppercase tracking-[0.3em]">Ready for deployment // Select target infrastructure</p>
                </div>
              </header>

              <div className="space-y-10">
                <Card title="URL_SCAN_CONFIGURATION_v2.0" className="border-emerald-500/30">
                  <div className="space-y-8">
                    <div>
                      <label className="block text-[10px] font-bold text-emerald-700 uppercase tracking-[0.4em] mb-4">Target_Endpoint</label>
                      <div className="relative">
                        <Globe className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-emerald-900" />
                        <Input 
                          className="pl-12 py-5 text-xl"
                          placeholder="https://target-system.io"
                          value={targetUrl}
                          onChange={(e: any) => setTargetUrl(e.target.value)}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-6">
                        <label className="block text-[10px] font-bold text-emerald-700 uppercase tracking-[0.4em]">Attack_Modules</label>
                        <div className="flex gap-4">
                          <button 
                            onClick={() => setSelectedTypes(['https', 'headers', 'bruteforce', 'sqli', 'xss', 'ports', 'dns'])}
                            className="text-[9px] text-emerald-500 hover:text-emerald-300 uppercase font-bold tracking-widest transition-colors"
                          >
                            [ SELECT_ALL ]
                          </button>
                          <button 
                            onClick={() => setSelectedTypes([])}
                            className="text-[9px] text-red-900 hover:text-red-500 uppercase font-bold tracking-widest transition-colors"
                          >
                            [ CLEAR_ALL ]
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {[
                          { id: 'https', label: 'SSL_VERIFY', desc: 'Cert validation' },
                          { id: 'headers', label: 'HEADER_ANALYSIS', desc: 'HTTP response audit' },
                          { id: 'bruteforce', label: 'DIR_ENUM', desc: 'Path discovery' },
                          { id: 'sqli', label: 'SQL_INJECT', desc: 'DB vulnerability' },
                          { id: 'xss', label: 'XSS_PROBE', desc: 'Script injection' },
                          { id: 'ports', label: 'PORT_SCAN', desc: 'Open port audit' },
                          { id: 'dns', label: 'DNS_LOOKUP', desc: 'Record analysis' },
                        ].map(type => (
                          <button
                            key={type.id}
                            onClick={() => {
                              setSelectedTypes(prev => 
                                prev.includes(type.id) ? prev.filter(t => t !== type.id) : [...prev, type.id]
                              );
                            }}
                            className={`text-left p-4 transition-all border-2 relative group ${
                              selectedTypes.includes(type.id) 
                                ? 'bg-emerald-500/10 border-emerald-500 text-emerald-400 shadow-[0_0_15px_rgba(16,185,129,0.2)]' 
                                : 'bg-black border-emerald-900/30 text-emerald-900 hover:border-emerald-500/40'
                            }`}
                          >
                            <div className="flex justify-between items-start mb-1">
                              <p className="font-black text-[10px] tracking-tighter">{type.label}</p>
                              <div className={`w-3 h-3 border ${selectedTypes.includes(type.id) ? 'bg-emerald-500 border-emerald-500' : 'border-emerald-900/50'}`}>
                                {selectedTypes.includes(type.id) && <CheckCircle className="w-full h-full text-black" />}
                              </div>
                            </div>
                            <p className="text-[8px] opacity-40 uppercase tracking-widest">{type.desc}</p>
                          </button>
                        ))}
                      </div>
                    </div>

                    <Button 
                      onClick={startScan} 
                      className="w-full py-5 text-xl font-black" 
                      disabled={loading || selectedTypes.length === 0}
                    >
                      {loading ? <Loader2 className="w-8 h-8 animate-spin" /> : <><Play className="w-6 h-6 fill-current" /> EXECUTE_SCAN</>}
                    </Button>
                  </div>
                </Card>
              </div>
            </motion.div>
          )}

          {view === 'filescan' && (
            <motion.div 
              key="filescan"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="max-w-4xl mx-auto"
            >
              <header className="mb-12">
                <h2 className="text-4xl font-black tracking-tighter mb-2 text-emerald-500 font-display">FILE_ANALYZER</h2>
                <p className="text-emerald-800 text-xs font-mono uppercase tracking-[0.3em]">Static analysis // Payload verification</p>
              </header>

              <Card title="FILE_SCAN_CONFIGURATION_v1.0" className="border-emerald-500/30">
                <div className="space-y-8">
                  <div>
                    <label className="block text-[10px] font-bold text-emerald-700 uppercase tracking-[0.4em] mb-4">Upload_Payload</label>
                    <div 
                      onClick={() => fileInputRef.current?.click()}
                      className={`border-2 border-dashed transition-all cursor-pointer p-16 flex flex-col items-center justify-center gap-6 ${
                        selectedFile ? 'border-emerald-500 bg-emerald-500/10' : 'border-emerald-900/30 hover:border-emerald-500/50 bg-black'
                      }`}
                    >
                      <input 
                        type="file" 
                        ref={fileInputRef} 
                        className="hidden" 
                        onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                      />
                      {selectedFile ? (
                        <>
                          <FileText className="w-16 h-16 text-emerald-500" />
                          <div className="text-center">
                            <p className="text-xl font-black text-emerald-400 uppercase tracking-widest">{selectedFile.name}</p>
                            <p className="text-xs text-emerald-800 uppercase tracking-tighter mt-1">{(selectedFile.size / 1024).toFixed(2)} KB</p>
                          </div>
                        </>
                      ) : (
                        <>
                          <Upload className="w-16 h-16 text-emerald-900" />
                          <p className="text-xs text-emerald-800 uppercase font-bold tracking-widest">Drop_File_Or_Click_To_Upload</p>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="bg-emerald-500/5 border border-emerald-500/20 p-6">
                    <div className="flex items-start gap-4">
                      <Zap className="w-6 h-6 text-emerald-500 shrink-0" />
                      <div className="space-y-2">
                        <p className="text-[10px] font-black text-emerald-500 uppercase tracking-widest">Analysis_Protocol</p>
                        <p className="text-[9px] text-emerald-700 uppercase leading-relaxed tracking-tighter">
                          Static analysis performs entropy checks, signature verification, and searches for embedded secrets or malicious patterns within the uploaded payload.
                        </p>
                      </div>
                    </div>
                  </div>

                  <Button 
                    onClick={startFileScan} 
                    className="w-full py-6 text-2xl font-black" 
                    disabled={loading || !selectedFile}
                  >
                    {loading ? <Loader2 className="w-8 h-8 animate-spin" /> : <><Activity className="w-8 h-8" /> ANALYZE_FILE</>}
                  </Button>
                </div>
              </Card>
            </motion.div>
          )}

          {view === 'history' && (
            <motion.div 
              key="history"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
            >
              <header className="mb-12 flex flex-col md:flex-row md:items-end justify-between gap-6">
                <div>
                  <h2 className="text-4xl font-black tracking-tighter mb-2 text-emerald-500">ARCHIVE_LOGS</h2>
                  <p className="text-emerald-800 text-xs font-mono uppercase tracking-[0.3em]">Historical assessment data // Decrypted records</p>
                </div>
                <div className="flex flex-wrap gap-4">
                  <div className="flex items-center gap-2 px-3 py-1.5 bg-black border border-emerald-500/20">
                    <Filter className="w-3 h-3 text-emerald-700" />
                    <select 
                      value={statusFilter} 
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="bg-transparent text-[10px] font-bold text-emerald-500 uppercase tracking-widest focus:outline-none cursor-pointer"
                    >
                      <option value="all">ALL_STATUS</option>
                      <option value="completed">SUCCESS</option>
                      <option value="scanning">RUNNING</option>
                      <option value="failed">FAILED</option>
                    </select>
                  </div>
                  <div className="flex items-center gap-2 px-3 py-1.5 bg-black border border-emerald-500/20">
                    <Zap className="w-3 h-3 text-emerald-700" />
                    <select 
                      value={riskFilter} 
                      onChange={(e) => setRiskFilter(e.target.value)}
                      className="bg-transparent text-[10px] font-bold text-emerald-500 uppercase tracking-widest focus:outline-none cursor-pointer"
                    >
                      <option value="all">ALL_RISK</option>
                      <option value="Low">LOW_RISK</option>
                      <option value="Medium">MED_RISK</option>
                      <option value="High">HIGH_RISK</option>
                      <option value="Critical">CRIT_RISK</option>
                    </select>
                  </div>
                  <Button variant="secondary" onClick={fetchScans}>
                    <History className="w-4 h-4" /> REFRESH
                  </Button>
                  <Button variant="outline" onClick={downloadAllScansJSON} disabled={scans.length === 0}>
                    <Download className="w-4 h-4" /> DOWNLOAD_ALL
                  </Button>
                </div>
              </header>

              <div className="space-y-4">
                {scans.filter(s => {
                  const statusMatch = statusFilter === 'all' || s.status === statusFilter;
                  const riskMatch = riskFilter === 'all' || s.risk_score === riskFilter;
                  return statusMatch && riskMatch;
                }).length === 0 ? (
                  <div className="text-center py-24 border-2 border-dashed border-emerald-900/30 bg-emerald-500/5">
                    <Search className="w-16 h-16 text-emerald-900 mx-auto mb-6" />
                    <p className="text-emerald-800 font-mono uppercase tracking-widest">No matching records found in archive.</p>
                  </div>
                ) : (
                  scans
                    .filter(s => {
                      const statusMatch = statusFilter === 'all' || s.status === statusFilter;
                      const riskMatch = riskFilter === 'all' || s.risk_score === riskFilter;
                      return statusMatch && riskMatch;
                    })
                    .map(scan => (
                    <Card 
                      key={scan.id} 
                      title={`LOG_ID_${scan.id}`} 
                      className={`transition-all group ${
                        scan.status === 'scanning' 
                          ? 'border-blue-500/50 shadow-[0_0_20px_rgba(59,130,246,0.15)] animate-pulse' 
                          : 'hover:border-emerald-500/40'
                      }`}
                    >
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                        <div className="flex items-center gap-6">
                          <div className={`w-14 h-14 border-2 flex items-center justify-center shrink-0 ${
                            scan.status === 'completed' ? 'border-emerald-500/40 text-emerald-500 bg-emerald-500/5' :
                            scan.status === 'scanning' ? 'border-blue-500/40 text-blue-500 bg-blue-500/5' :
                            'border-red-500/40 text-red-500 bg-red-500/5'
                          }`}>
                            {scan.status === 'completed' ? <CheckCircle className="w-8 h-8" /> :
                             scan.status === 'scanning' ? <Loader2 className="w-8 h-8 animate-spin" /> :
                             <XCircle className="w-8 h-8" />}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-4 mb-2">
                              <h4 className="font-black text-xl tracking-tighter text-emerald-400 truncate max-w-md">{scan.target_url}</h4>
                              <StatusBadge status={scan.status} />
                            </div>
                            <div className="flex flex-wrap items-center gap-4">
                              <span className="text-[10px] text-emerald-900 font-mono uppercase tracking-widest">{new Date(scan.created_at).toLocaleString()}</span>
                              <Badge severity={scan.risk_score}>{scan.risk_score} Risk</Badge>
                              {scan.usage_count !== undefined && (
                                <span className="text-[9px] text-emerald-700 font-mono uppercase tracking-widest bg-emerald-500/5 px-2 py-0.5 border border-emerald-500/10">
                                  Access_Count: {scan.usage_count}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 self-end md:self-center">
                          {scan.status === 'scanning' && (
                            <button 
                              onClick={() => cancelScan(scan.id)}
                              className="p-2 text-blue-900 hover:text-blue-500 hover:bg-blue-500/10 transition-all rounded-none border border-transparent hover:border-blue-500/20"
                              title="Cancel Scan"
                            >
                              <XCircle className="w-4 h-4" />
                            </button>
                          )}
                          <button 
                            onClick={() => deleteScan(scan.id)}
                            className="p-2 text-red-900 hover:text-red-500 hover:bg-red-500/10 transition-all rounded-none border border-transparent hover:border-red-500/20"
                            title="Delete Log"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                          {scan.status === 'completed' && (
                            <Button 
                              variant="outline" 
                              onClick={() => { setSelectedScan(scan); setView('report'); }}
                              className="group-hover:bg-emerald-500 group-hover:text-black"
                            >
                              DECRYPT_REPORT <ChevronRight className="w-4 h-4" />
                            </Button>
                          )}
                        </div>
                      </div>
                    </Card>
                  ))
                )}
              </div>
            </motion.div>
          )}

          {view === 'report' && selectedScan && (
            <motion.div 
              key="report"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              className="max-w-5xl mx-auto"
            >
              <header className="mb-12 flex justify-between items-start">
                <div>
                  <div className="flex items-center gap-4 mb-3">
                    <h2 className="text-4xl font-black tracking-tighter text-emerald-500">DECRYPTED_REPORT</h2>
                    <StatusBadge status={selectedScan.status} />
                  </div>
                  <p className="text-emerald-800 text-xs font-mono uppercase tracking-[0.3em]">Security analysis for <span className="text-emerald-400">{selectedScan.target_url}</span></p>
                </div>
                <div className="flex gap-4">
                  <Button variant="secondary" onClick={() => setView('history')}>
                    <History className="w-4 h-4" /> BACK_TO_HISTORY
                  </Button>
                  <Button variant="outline" onClick={() => downloadJSON(selectedScan)}>
                    <Download className="w-4 h-4" /> EXPORT_JSON
                  </Button>
                  <Button variant="primary" onClick={() => downloadPDF(selectedScan)}>
                    <Download className="w-4 h-4" /> EXPORT_PDF
                  </Button>
                </div>
              </header>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
                <div className="lg:col-span-2 space-y-10">
                  {/* Findings */}
                  <section>
                    <h3 className="text-[10px] font-bold text-emerald-900 uppercase tracking-[0.4em] mb-6">Vulnerability_Findings</h3>
                    <div className="space-y-6">
                      {JSON.parse(selectedScan.report_json).findings.length === 0 ? (
                        <Card title="SCAN_RESULT_SUCCESS" className="border-emerald-500/40 text-center py-12">
                          <CheckCircle className="w-16 h-16 text-emerald-500 mx-auto mb-6" />
                          <p className="font-black text-xl text-emerald-400 tracking-tighter">ZERO_THREATS_DETECTED</p>
                          <p className="text-[10px] text-emerald-800 uppercase tracking-widest mt-2">Infrastructure follows established security protocols.</p>
                        </Card>
                      ) : (
                        JSON.parse(selectedScan.report_json).findings.map((finding: Finding, idx: number) => (
                          <Card key={idx} title={`FINDING_ID_${idx}`} className="border-l-4 border-l-red-500 bg-black">
                            <div className="flex justify-between items-start mb-4">
                              <h4 className="font-black text-xl tracking-tighter text-emerald-400">{finding.type}</h4>
                              <Badge severity={finding.severity}>{finding.severity}</Badge>
                            </div>
                            <p className="text-emerald-800 text-xs leading-relaxed uppercase tracking-tighter">{finding.description}</p>
                          </Card>
                        ))
                      )}
                    </div>
                  </section>

                  {/* Log Analysis */}
                  <section>
                    <h3 className="text-[10px] font-bold text-emerald-900 uppercase tracking-[0.4em] mb-6">Execution_Logs</h3>
                    <div className="bg-black border border-emerald-500/20 p-6 font-mono text-[10px] overflow-x-auto max-h-[500px] overflow-y-auto shadow-inner">
                      {JSON.parse(selectedScan.report_json).logs.map((log: string, idx: number) => (
                        <div key={idx} className={`py-1 flex gap-4 ${
                          log.includes('[ALERT]') ? 'text-red-400 font-bold' :
                          log.includes('[WARN]') ? 'text-yellow-400' :
                          log.includes('[FAIL]') ? 'text-red-500' :
                          log.includes('[PASS]') ? 'text-emerald-400' :
                          'text-emerald-900'
                        }`}>
                          <span className="opacity-30">[{idx.toString().padStart(3, '0')}]</span>
                          <span>{log}</span>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>

                <div className="space-y-10">
                  {/* Summary Card */}
                  <Card title="THREAT_ASSESSMENT" className="bg-black border-emerald-500/30">
                    <div className="flex flex-col items-center py-4">
                      <div className={`w-40 h-40 border-4 flex items-center justify-center mb-8 relative ${
                        selectedScan.risk_score === 'High' || selectedScan.risk_score === 'Critical' ? 'border-red-500/20 text-red-500' :
                        selectedScan.risk_score === 'Medium' ? 'border-yellow-500/20 text-yellow-500' :
                        'border-emerald-500/20 text-emerald-500'
                      }`}>
                        <div className="absolute inset-0 border border-current opacity-10 animate-ping" />
                        <div className="text-center">
                          <p className="text-4xl font-black tracking-tighter">{selectedScan.risk_score}</p>
                          <p className="text-[10px] uppercase font-bold tracking-[0.3em] opacity-60">Level</p>
                        </div>
                      </div>
                      
                      <div className="w-full space-y-4">
                        <div className="flex justify-between text-[10px] font-bold uppercase tracking-widest">
                          <span className="text-emerald-900">Total_Findings</span>
                          <span className="text-emerald-400">{JSON.parse(selectedScan.report_json).findings.length}</span>
                        </div>
                        <div className="flex justify-between text-[10px] font-bold uppercase tracking-widest">
                          <span className="text-emerald-900">Scan_Duration</span>
                          <span className="text-emerald-400">12.4s</span>
                        </div>
                        <div className="flex justify-between text-[10px] font-bold uppercase tracking-widest">
                          <span className="text-emerald-900">Modules_Active</span>
                          <span className="text-emerald-400">{JSON.parse(selectedScan.vulnerability_types).length}</span>
                        </div>
                        <div className="flex justify-between text-[10px] font-bold uppercase tracking-widest pt-4 border-t border-emerald-900/30 mt-4">
                          <span className="text-emerald-900">Archive_Usage</span>
                          <span className="text-emerald-400">{selectedScan.usage_count} sessions</span>
                        </div>
                      </div>
                    </div>
                  </Card>

                  <Card title="SECURITY_ADVISORY" className="bg-emerald-500/5 border-emerald-500/20">
                    <AlertTriangle className="w-8 h-8 text-emerald-500 mb-4" />
                    <h4 className="font-black text-xs mb-3 uppercase tracking-widest text-emerald-500">Protocol_Notice</h4>
                    <p className="text-[10px] text-emerald-800 leading-relaxed uppercase tracking-tighter">
                      Automated probing complete. Heuristic analysis suggests manual verification for critical infrastructure nodes.
                    </p>
                  </Card>

                  <Card title="VULNERABILITY_MECHANICS" className="bg-black border-emerald-500/20">
                    <div className="space-y-4">
                      <div className="border-b border-emerald-900/30 pb-3">
                        <p className="text-[10px] font-black text-emerald-500 mb-1 uppercase tracking-widest">SQL_Injection</p>
                        <p className="text-[9px] text-emerald-800 leading-relaxed uppercase tracking-tighter">Attacker injects malicious SQL code into input fields to bypass authentication or dump database contents via the target link.</p>
                      </div>
                      <div className="border-b border-emerald-900/30 pb-3">
                        <p className="text-[10px] font-black text-emerald-500 mb-1 uppercase tracking-widest">Cross_Site_Scripting</p>
                        <p className="text-[9px] text-emerald-800 leading-relaxed uppercase tracking-tighter">Malicious scripts are executed in the victim's browser through the link, allowing session hijacking or data theft.</p>
                      </div>
                      <div className="pb-1">
                        <p className="text-[10px] font-black text-emerald-500 mb-1 uppercase tracking-widest">Insecure_Headers</p>
                        <p className="text-[9px] text-emerald-800 leading-relaxed uppercase tracking-tighter">Missing security headers (CSP, HSTS) allow attackers to perform clickjacking or downgrade attacks on the connection.</p>
                      </div>
                    </div>
                  </Card>
                </div>
              </div>

              <div className="mt-12 pt-8 border-t border-emerald-900/30 flex justify-center">
                <Button variant="secondary" onClick={() => setView('history')} className="px-12 py-4 text-lg">
                  <History className="w-6 h-6" /> RETURN_TO_SCAN_HISTORY
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
