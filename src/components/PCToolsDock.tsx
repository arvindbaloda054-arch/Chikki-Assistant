import React, { useState, useEffect } from 'react';
import {
  Brain,
  Code2,
  Compass,
  Copy,
  Download,
  ExternalLink,
  Flame,
  Globe,
  Lock,
  Maximize2,
  MessageSquare,
  Mic,
  Minus,
  Monitor,
  Music,
  Play,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  Send,
  Share2,
  Smartphone,
  Sparkles,
  Terminal,
  Trash2,
  UserCheck,
  Volume2,
  VolumeX,
  X,
  Youtube,
} from 'lucide-react';
import type { PCAction, RememberedItem, VoiceLockProfile } from '../types';

interface PCToolsDockProps {
  currentAction?: PCAction | null;
  onClearAction?: () => void;
  voiceLockProfile: VoiceLockProfile;
  onOpenVoiceLockSettings: () => void;
  onTriggerVoiceLock: () => void;
  onSendChatMessage: (msg: string) => void;
  mode: 'pc' | 'mobile';
  onToggleMode: (newMode: 'pc' | 'mobile') => void;
  rememberedItems?: RememberedItem[];
  onDeleteMemory?: (id: string) => void;
}

export const PCToolsDock: React.FC<PCToolsDockProps> = ({
  currentAction,
  onClearAction,
  voiceLockProfile,
  onOpenVoiceLockSettings,
  onTriggerVoiceLock,
  onSendChatMessage,
  mode,
  onToggleMode,
  rememberedItems = [],
  onDeleteMemory,
}) => {
  const [activeTab, setActiveTab] = useState<'youtube' | 'chrome' | 'code' | 'whatsapp' | 'memory'>('youtube');
  const [isMinimized, setIsMinimized] = useState(false);
  const [newMemoryName, setNewMemoryName] = useState('');
  const [newMemoryRel, setNewMemoryRel] = useState('दोस्त (Friend)');
  const [newMemoryNote, setNewMemoryNote] = useState('');

  // YouTube states
  const [youtubeQuery, setYoutubeQuery] = useState('Lo-Fi Relaxing Beats');
  const [currentVideoId, setCurrentVideoId] = useState('jfKfPfyJRdk'); // Lo-Fi Girl live
  const [isPlaying, setIsPlaying] = useState(true);

  // Chrome states
  const [chromeSearchQuery, setChromeSearchQuery] = useState('');
  const [chromeUrl, setChromeUrl] = useState('https://www.google.com');

  // Code Studio states
  const [appTitle, setAppTitle] = useState('Live Calculator App');
  const [codeLanguage, setCodeLanguage] = useState('html');
  const [sourceCode, setSourceCode] = useState(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: system-ui, sans-serif; background: #0f172a; color: white; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; margin: 0; }
    .calc { background: #1e293b; padding: 24px; border-radius: 20px; box-shadow: 0 10px 30px rgba(0,0,0,0.5); width: 260px; }
    #display { width: 100%; height: 50px; background: #020617; border: 1px solid #334155; border-radius: 12px; color: #38bdf8; font-size: 24px; text-align: right; padding: 10px; box-sizing: border-box; margin-bottom: 16px; }
    .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
    button { padding: 14px; border: none; border-radius: 10px; background: #334155; color: white; font-size: 16px; cursor: pointer; transition: 0.1s; }
    button:hover { background: #475569; }
    button.op { background: #0284c7; }
    button.eq { background: #10b981; grid-column: span 2; }
    button.c { background: #ef4444; }
  </style>
</head>
<body>
  <div class="calc">
    <input type="text" id="display" readonly value="0">
    <div class="grid">
      <button class="c" onclick="c()">C</button>
      <button onclick="a('/')">/</button>
      <button onclick="a('*')">*</button>
      <button onclick="a('-')">-</button>
      <button onclick="a('7')">7</button>
      <button onclick="a('8')">8</button>
      <button onclick="a('9')">9</button>
      <button class="op" onclick="a('+')">+</button>
      <button onclick="a('4')">4</button>
      <button onclick="a('5')">5</button>
      <button onclick="a('6')">6</button>
      <button class="eq" onclick="calc()">=</button>
      <button onclick="a('1')">1</button>
      <button onclick="a('2')">2</button>
      <button onclick="a('3')">3</button>
      <button onclick="a('0')">0</button>
    </div>
  </div>
  <script>
    let d = document.getElementById('display');
    function a(v){ if(d.value==='0') d.value=''; d.value+=v; }
    function c(){ d.value='0'; }
    function calc(){ try{ d.value = eval(d.value); }catch{ d.value='Error'; } }
  </script>
</body>
</html>`);

  // WhatsApp states
  const [waPhone, setWaPhone] = useState('');
  const [waMessage, setWaMessage] = useState('Hello from Chikki AI Assistant!');
  const [copiedCode, setCopiedCode] = useState(false);

  // Opens external apps in their real native apps (same pattern as YouTube:
  // bridge first, browser fallback) — never inside the WebView.
  const openNativeTarget = (target: string, query = '') => {
    const t = target.trim().toLowerCase();
    const clean = query.trim();
    if (window.ChikkiAndroid?.openTarget) {
      window.ChikkiAndroid.openTarget(t, clean);
      return;
    }
    const user = clean.replace(/^@/, '').replace(/\s+/g, '');
    const urls: Record<string, string> = {
      whatsapp: clean.replace(/\D/g, '')
        ? `https://wa.me/${clean.replace(/\D/g, '')}`
        : 'https://www.whatsapp.com/',
      instagram: user ? `https://www.instagram.com/${user}/` : 'https://www.instagram.com/',
      instagram_dm: user ? `https://ig.me/m/${user}` : 'https://www.instagram.com/',
      facebook: user ? `https://www.facebook.com/${user}` : 'https://www.facebook.com/',
      telegram: user ? `https://t.me/${user}` : 'https://telegram.org/',
      snapchat: user ? `https://www.snapchat.com/add/${user}` : 'https://www.snapchat.com/',
      twitter: user ? `https://x.com/${user}` : 'https://x.com/',
      x: user ? `https://x.com/${user}` : 'https://x.com/',
      spotify: clean
        ? `https://open.spotify.com/search/${encodeURIComponent(clean)}`
        : 'https://open.spotify.com/',
      netflix: 'https://www.netflix.com/',
      gmail: 'https://mail.google.com/',
      chrome: clean
        ? `https://www.google.com/search?q=${encodeURIComponent(clean)}`
        : 'https://www.google.com/',
      maps: clean
        ? `https://www.google.com/maps/search/${encodeURIComponent(clean)}`
        : 'https://maps.google.com/',
      paytm: 'https://paytm.com/',
      phonepe: 'https://www.phonepe.com/',
      playstore: 'https://play.google.com/store',
    };
    const url = urls[t];
    if (url) {
      window.open(url, '_blank');
    }
  };

  // Sync incoming pcAction from Chikki's Gemini response
  useEffect(() => {
    if (!currentAction) return;

    if (currentAction.actionType === 'youtube') {
      setActiveTab('youtube');
      setIsMinimized(false);
      if (currentAction.query) {
        setYoutubeQuery(currentAction.query);
        handleYouTubeSearch(currentAction.query);
      }
    } else if (currentAction.actionType === 'chrome') {
      setActiveTab('chrome');
      setIsMinimized(false);
      if (currentAction.url) {
        setChromeUrl(currentAction.url);
      } else if (currentAction.query) {
        setChromeSearchQuery(currentAction.query);
        handleOpenChromeGoogle(currentAction.query);
      }
    } else if (currentAction.actionType === 'code_app') {
      setActiveTab('code');
      setIsMinimized(false);
      if (currentAction.appName) setAppTitle(currentAction.appName);
      if (currentAction.language) setCodeLanguage(currentAction.language);
      if (currentAction.code) setSourceCode(currentAction.code);
    } else if (currentAction.actionType === 'whatsapp') {
      setActiveTab('whatsapp');
      setIsMinimized(false);
      if (currentAction.phone) setWaPhone(currentAction.phone);
      if (currentAction.message) setWaMessage(currentAction.message);
      // Native Android: open WhatsApp directly (same pattern as YouTube)
      if (currentAction.phone && window.ChikkiAndroid?.openWhatsApp) {
        window.ChikkiAndroid.openWhatsApp(currentAction.phone, currentAction.message || '');
      }
    } else if (currentAction.actionType === 'open_app' && currentAction.target) {
      const target = currentAction.target.toLowerCase();
      if (target === 'whatsapp') {
        setActiveTab('whatsapp');
        setIsMinimized(false);
        if (currentAction.phone) setWaPhone(currentAction.phone);
        if (currentAction.message) setWaMessage(currentAction.message);
        if (window.ChikkiAndroid?.openWhatsApp) {
          window.ChikkiAndroid.openWhatsApp(currentAction.phone || '', currentAction.message || '');
        } else {
          openNativeTarget('whatsapp', currentAction.phone || '');
        }
      } else if (target === 'youtube') {
        setActiveTab('youtube');
        setIsMinimized(false);
        if (currentAction.query) {
          setYoutubeQuery(currentAction.query);
          handleYouTubeSearch(currentAction.query);
        }
      } else {
        openNativeTarget(target, currentAction.query || '');
      }
    } else if (currentAction.actionType === 'lock_control') {
      if (currentAction.command === 'lock') {
        onTriggerVoiceLock();
      }
    }
  }, [currentAction]);

  const handleYouTubeSearch = (q: string) => {
    const clean = q.trim();
    if (!clean) return;
    // Native Android: open the real YouTube app (or browser), never a WebView embed
    if (window.ChikkiAndroid?.openYouTube) {
      window.ChikkiAndroid.openYouTube(clean);
      return;
    }
    const lower = clean.toLowerCase();

    // Map common requests to verified embeddable YouTube video streams
    if (lower.includes('lofi') || lower.includes('study') || lower.includes('chill') || lower.includes('relax')) {
      setCurrentVideoId('jfKfPfyJRdk');
    } else if (lower.includes('arijit') || lower.includes('song') || lower.includes('romantic')) {
      setCurrentVideoId('Umqb9KENgmk'); // Arijit Mashup
    } else if (lower.includes('coding') || lower.includes('synthwave')) {
      setCurrentVideoId('4xDzrJKXOOY'); // Synthwave radio
    } else if (lower.includes('nature') || lower.includes('rain') || lower.includes('water')) {
      setCurrentVideoId('mPZkdNFkNps'); // Rain sounds
    } else {
      // Direct YouTube Search link
      window.open(`https://www.youtube.com/results?search_query=${encodeURIComponent(clean)}`, '_blank');
    }
  };

  const handleOpenChromeGoogle = (query?: string) => {
    const q = (query || chromeSearchQuery).trim();
    // Native Android: Google search inside the real Chrome app (deep link)
    if (q && window.ChikkiAndroid?.openTarget) {
      window.ChikkiAndroid.openTarget('chrome', q);
      return;
    }
    if (q) {
      window.open(`https://www.google.com/search?q=${encodeURIComponent(q)}`, '_blank');
    } else {
      window.open('https://www.google.com', '_blank');
    }
  };

  const handleOpenUrl = (url: string) => {
    let clean = url.trim();
    if (!clean.startsWith('http://') && !clean.startsWith('https://')) {
      clean = 'https://' + clean;
    }
    window.open(clean, '_blank');
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(sourceCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Ignore
    }
  };

  const handleDownloadCode = () => {
    const blob = new Blob([sourceCode], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${appTitle.replace(/\s+/g, '_').toLowerCase()}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleOpenWhatsApp = () => {
    const cleanNum = waPhone.replace(/\D/g, '');
    // Native Android: open the real WhatsApp app (same as YouTube), never a WebView
    if (window.ChikkiAndroid?.openWhatsApp) {
      window.ChikkiAndroid.openWhatsApp(cleanNum, waMessage);
      return;
    }
    const encoded = encodeURIComponent(waMessage);
    const target = cleanNum
      ? `https://wa.me/${cleanNum}?text=${encoded}`
      : `https://api.whatsapp.com/send?text=${encoded}`;
    window.open(target, '_blank');
  };

  // Pre-built Starter Templates for 1-click App Creation
  const loadTemplate = (name: string) => {
    if (name === 'timer') {
      setAppTitle('Pomodoro Focus Timer');
      setSourceCode(`<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  body { font-family: system-ui, sans-serif; background: #090d16; color: white; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; margin: 0; }
  .box { background: #131c2e; border: 1px solid #1e293b; padding: 32px; border-radius: 24px; text-align: center; box-shadow: 0 15px 40px rgba(0,0,0,0.6); }
  h1 { margin: 0 0 10px; font-size: 22px; color: #38bdf8; }
  #time { font-size: 64px; font-weight: bold; font-family: monospace; color: #f8fafc; margin: 16px 0; }
  .btns { display: flex; gap: 12px; justify-content: center; }
  button { padding: 12px 24px; border: none; border-radius: 12px; font-weight: bold; cursor: pointer; font-size: 14px; }
  .start { background: #10b981; color: white; }
  .reset { background: #334155; color: white; }
</style>
</head>
<body>
<div class="box">
  <h1>⏱️ Pomodoro Timer</h1>
  <div id="time">25:00</div>
  <div class="btns">
    <button class="start" id="btn" onclick="toggle()">Start</button>
    <button class="reset" onclick="reset()">Reset</button>
  </div>
</div>
<script>
  let sec = 1500, timer = null;
  function update(){
    let m = Math.floor(sec/60), s = sec%60;
    document.getElementById('time').innerText = String(m).padStart(2,'0') + ':' + String(s).padStart(2,'0');
  }
  function toggle(){
    if(timer){ clearInterval(timer); timer=null; document.getElementById('btn').innerText='Start'; }
    else {
      timer = setInterval(()=>{ if(sec>0){ sec--; update(); } else { clearInterval(timer); alert('Time up!'); } }, 1000);
      document.getElementById('btn').innerText='Pause';
    }
  }
  function reset(){ clearInterval(timer); timer=null; sec=1500; update(); document.getElementById('btn').innerText='Start'; }
</script>
</body>
</html>`);
    } else if (name === 'game') {
      setAppTitle('Tic-Tac-Toe Game');
      setSourceCode(`<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  body { font-family: system-ui, sans-serif; background: #0f172a; color: white; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; margin: 0; }
  h2 { color: #38bdf8; margin-bottom: 8px; }
  #status { margin-bottom: 16px; font-size: 18px; color: #94a3b8; }
  .board { display: grid; grid-template-columns: repeat(3, 80px); gap: 8px; }
  .cell { width: 80px; height: 80px; background: #1e293b; border-radius: 12px; font-size: 32px; font-weight: bold; display: flex; align-items: center; justify-content: center; cursor: pointer; color: #f8fafc; transition: 0.1s; }
  .cell:hover { background: #334155; }
  button.reset { margin-top: 20px; padding: 10px 24px; border: none; border-radius: 10px; background: #38bdf8; color: #0f172a; font-weight: bold; cursor: pointer; }
</style>
</head>
<body>
  <h2>🎮 Tic-Tac-Toe</h2>
  <div id="status">Turn: X</div>
  <div class="board" id="board"></div>
  <button class="reset" onclick="init()">Restart</button>
<script>
  let b = Array(9).fill(null), turn = 'X', done = false;
  function init(){
    b = Array(9).fill(null); turn = 'X'; done = false;
    document.getElementById('status').innerText = 'Turn: X';
    let el = document.getElementById('board');
    el.innerHTML = '';
    b.forEach((_, i) => {
      let c = document.createElement('div');
      c.className = 'cell';
      c.onclick = () => move(i);
      el.appendChild(c);
    });
  }
  function move(i){
    if(b[i] || done) return;
    b[i] = turn;
    let cells = document.getElementsByClassName('cell');
    cells[i].innerText = turn;
    cells[i].style.color = turn === 'X' ? '#38bdf8' : '#f43f5e';
    if(check()){
      document.getElementById('status').innerText = 'Winner: ' + turn + ' 🎉';
      done = true; return;
    }
    if(b.every(x=>x)){ document.getElementById('status').innerText = 'Draw Game!'; done = true; return; }
    turn = turn === 'X' ? 'O' : 'X';
    document.getElementById('status').innerText = 'Turn: ' + turn;
  }
  function check(){
    const wins = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
    return wins.some(([x,y,z]) => b[x] && b[x]===b[y] && b[x]===b[z]);
  }
  init();
</script>
</body>
</html>`);
    } else if (name === 'weather') {
      setAppTitle('Weather Forecast Dashboard');
      setSourceCode(`<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  body { font-family: system-ui, sans-serif; background: #020617; color: white; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; margin: 0; }
  .card { background: linear-gradient(135deg, #1e293b, #0f172a); border: 1px solid #334155; padding: 32px; border-radius: 24px; text-align: center; width: 280px; box-shadow: 0 20px 40px rgba(0,0,0,0.6); }
  .icon { font-size: 54px; margin: 10px 0; }
  .temp { font-size: 48px; font-weight: 800; color: #38bdf8; }
  .city { font-size: 20px; font-weight: 600; color: #f1f5f9; }
  .desc { color: #94a3b8; font-size: 14px; margin-top: 4px; }
  .stats { display: flex; justify-content: space-around; margin-top: 24px; padding-top: 16px; border-top: 1px solid #334155; font-size: 13px; color: #cbd5e1; }
</style>
</head>
<body>
  <div class="card">
    <div class="city">New Delhi, IN</div>
    <div class="icon">⛅</div>
    <div class="temp">24°C</div>
    <div class="desc">Partly Cloudy · Pleasant Breeze</div>
    <div class="stats">
      <div>💧 48%<br><span style="color:#64748b">Humidity</span></div>
      <div>💨 12 km/h<br><span style="color:#64748b">Wind</span></div>
      <div>☀️ UV 3<br><span style="color:#64748b">Moderate</span></div>
    </div>
  </div>
</body>
</html>`);
    }
  };

  return (
    <div className="w-full bg-slate-900/90 border border-cyan-500/30 rounded-2xl sm:rounded-3xl shadow-[0_10px_40px_rgba(6,182,212,0.12)] overflow-hidden backdrop-blur-xl flex flex-col transition-all">
      {/* Top Bar with Platform Switcher & Window Controls */}
      <div className="bg-slate-950/80 px-4 py-3 border-b border-slate-800 flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-cyan-600 to-blue-600 flex items-center justify-center text-white shadow-[0_0_15px_rgba(6,182,212,0.3)]">
            <Monitor className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
              <span>PC AI Workstation & Studio</span>
              <span className="text-[10px] font-normal px-2 py-0.5 rounded-full bg-cyan-950 text-cyan-300 border border-cyan-500/30">
                Multi-Assistant
              </span>
            </h4>
          </div>
        </div>

        {/* Dual Mode Switcher (PC Desktop vs Mobile Assistant) */}
        <div className="flex items-center gap-2">
          <div className="bg-slate-900 border border-slate-700/80 rounded-xl p-0.5 flex items-center text-xs">
            <button
              type="button"
              onClick={() => onToggleMode('pc')}
              className={`px-2.5 py-1 rounded-lg flex items-center gap-1.5 transition-all cursor-pointer ${
                mode === 'pc'
                  ? 'bg-cyan-500/20 text-cyan-300 font-semibold border border-cyan-500/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">PC Mode</span>
            </button>
            <button
              type="button"
              onClick={() => onToggleMode('mobile')}
              className={`px-2.5 py-1 rounded-lg flex items-center gap-1.5 transition-all cursor-pointer ${
                mode === 'mobile'
                  ? 'bg-emerald-500/20 text-emerald-300 font-semibold border border-emerald-500/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Mobile Assistant</span>
            </button>
          </div>

          {/* Voice Lock Button */}
          <button
            type="button"
            onClick={onOpenVoiceLockSettings}
            className={`px-2.5 py-1 rounded-xl text-xs flex items-center gap-1.5 border transition-all cursor-pointer ${
              voiceLockProfile.isLocked
                ? 'bg-red-500/20 text-red-300 border-red-500/40 shadow-[0_0_15px_rgba(239,68,68,0.3)]'
                : 'bg-slate-800 text-slate-300 border-slate-700 hover:border-cyan-400 hover:text-cyan-300'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            <span className="hidden md:inline">
              {voiceLockProfile.isLocked ? 'वॉइस लॉक सक्रिय' : 'वॉइस लॉक'}
            </span>
          </button>

          {/* Minimize toggle */}
          <button
            type="button"
            onClick={() => setIsMinimized(!isMinimized)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            {isMinimized ? <Maximize2 className="w-3.5 h-3.5" /> : <Minus className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {!isMinimized && (
        <>
          {/* Tool Navigation Tabs */}
          <div className="bg-slate-900/60 px-4 pt-2 border-b border-slate-800 flex items-center gap-2 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('youtube')}
              className={`px-3 py-2 text-xs font-medium rounded-t-xl flex items-center gap-1.5 transition-colors cursor-pointer border-b-2 ${
                activeTab === 'youtube'
                  ? 'bg-red-500/10 text-red-400 border-red-500'
                  : 'text-slate-400 hover:text-slate-200 border-transparent'
              }`}
            >
              <Youtube className="w-3.5 h-3.5 text-red-400" />
              <span>YouTube Controller</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('chrome')}
              className={`px-3 py-2 text-xs font-medium rounded-t-xl flex items-center gap-1.5 transition-colors cursor-pointer border-b-2 ${
                activeTab === 'chrome'
                  ? 'bg-blue-500/10 text-blue-400 border-blue-500'
                  : 'text-slate-400 hover:text-slate-200 border-transparent'
              }`}
            >
              <Globe className="w-3.5 h-3.5 text-blue-400" />
              <span>Chrome & Web</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('code')}
              className={`px-3 py-2 text-xs font-medium rounded-t-xl flex items-center gap-1.5 transition-colors cursor-pointer border-b-2 ${
                activeTab === 'code'
                  ? 'bg-cyan-500/10 text-cyan-400 border-cyan-500'
                  : 'text-slate-400 hover:text-slate-200 border-transparent'
              }`}
            >
              <Code2 className="w-3.5 h-3.5 text-cyan-400" />
              <span>AI Code & App Studio</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('whatsapp')}
              className={`px-3 py-2 text-xs font-medium rounded-t-xl flex items-center gap-1.5 transition-colors cursor-pointer border-b-2 ${
                activeTab === 'whatsapp'
                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500'
                  : 'text-slate-400 hover:text-slate-200 border-transparent'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5 text-emerald-400" />
              <span>WhatsApp</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('memory')}
              className={`px-3 py-2 text-xs font-medium rounded-t-xl flex items-center gap-1.5 transition-colors cursor-pointer border-b-2 ${
                activeTab === 'memory'
                  ? 'bg-amber-500/10 text-amber-300 border-amber-400'
                  : 'text-slate-400 hover:text-slate-200 border-transparent'
              }`}
            >
              <Brain className="w-3.5 h-3.5 text-amber-400" />
              <span>Memory Vault ({rememberedItems.length})</span>
            </button>
          </div>

          {/* Quick native app openers — same pattern as YouTube (real apps, not WebView) */}
          <div className="px-4 py-2 bg-slate-950/60 border-b border-slate-800 flex items-center gap-1.5 overflow-x-auto">
            <span className="text-[10px] font-semibold tracking-wide text-slate-500 shrink-0 mr-1">
              OPEN APP:
            </span>
            {(['instagram', 'facebook', 'telegram', 'snapchat', 'spotify', 'netflix'] as const).map(
              (t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => openNativeTarget(t, '')}
                  className="px-2.5 py-1 rounded-full text-[11px] font-medium capitalize bg-cyan-500/10 text-cyan-300 border border-cyan-500/30 hover:bg-cyan-500/20 transition-colors cursor-pointer shrink-0"
                >
                  {t === 'spotify' ? 'Spotify' : t}
                </button>
              )
            )}
          </div>

          {/* Active Tab Panel */}
          <div className="p-4 bg-slate-950/50">
            {/* 1. YOUTUBE CONTROLLER */}
            {activeTab === 'youtube' && (
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      value={youtubeQuery}
                      onChange={(e) => setYoutubeQuery(e.target.value)}
                      placeholder="YouTube पर क्या खोजें? उदा. Arijit Singh, Lo-Fi, Python Tutorial..."
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-red-400"
                    />
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleYouTubeSearch(youtubeQuery)}
                    className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white font-medium text-xs rounded-xl flex items-center gap-1.5 cursor-pointer shadow-lg shadow-red-950"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>चलाएं</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      window.open(
                        `https://www.youtube.com/results?search_query=${encodeURIComponent(youtubeQuery)}`,
                        '_blank'
                      )
                    }
                    className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl cursor-pointer"
                    title="Open in YouTube Tab"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </button>
                </div>

                {/* Embedded YouTube Player */}
                <div className="relative w-full aspect-video rounded-xl overflow-hidden border border-slate-800 bg-black shadow-inner">
                  <iframe
                    className="w-full h-full"
                    src={`https://www.youtube-nocookie.com/embed/${currentVideoId}?autoplay=1&enablejsapi=1`}
                    title="YouTube Player"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>

                {/* Quick Song / Video Buttons */}
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  <span className="text-[11px] text-slate-400 shrink-0">त्वरित संगीत:</span>
                  {[
                    { label: '🎧 Lo-Fi Beats', q: 'lofi study beats' },
                    { label: '💖 Arijit Hits', q: 'Arijit Singh romantic hits' },
                    { label: '⚡ Synthwave Chill', q: 'synthwave chill' },
                    { label: '🌧️ Nature Rain', q: 'nature rain sounds' },
                  ].map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        setYoutubeQuery(item.q);
                        handleYouTubeSearch(item.q);
                      }}
                      className="text-[11px] bg-slate-900 hover:bg-slate-800 text-slate-300 px-2.5 py-1 rounded-lg border border-slate-800 shrink-0 cursor-pointer"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 2. CHROME & WEB BROWSER */}
            {activeTab === 'chrome' && (
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      value={chromeSearchQuery}
                      onChange={(e) => setChromeSearchQuery(e.target.value)}
                      placeholder="Google या Chrome में क्या खोजें? उदा. Latest AI news, weather..."
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-400"
                    />
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleOpenChromeGoogle()}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white font-medium text-xs rounded-xl flex items-center gap-1.5 cursor-pointer shadow-lg shadow-blue-950"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>Google खोजें</span>
                  </button>
                </div>

                {/* Direct URL Navigator */}
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={chromeUrl}
                    onChange={(e) => setChromeUrl(e.target.value)}
                    placeholder="वेबसाइट का URL दर्ज करें (उदा. https://wikipedia.org)"
                    className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-400"
                  />
                  <button
                    type="button"
                    onClick={() => handleOpenUrl(chromeUrl)}
                    className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-cyan-300 font-medium text-xs rounded-xl flex items-center gap-1.5 cursor-pointer border border-slate-700"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Chrome में खोलें</span>
                  </button>
                </div>

                {/* Popular Bookmarks */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  {[
                    { name: 'Google Search', url: 'https://www.google.com', icon: '🔍' },
                    { name: 'Wikipedia', url: 'https://www.wikipedia.org', icon: '📚' },
                    { name: 'GitHub', url: 'https://github.com', icon: '🐙' },
                    { name: 'Google Maps', url: 'https://maps.google.com', icon: '🗺️' },
                  ].map((bm) => (
                    <button
                      key={bm.name}
                      type="button"
                      onClick={() => handleOpenUrl(bm.url)}
                      className="p-2.5 bg-slate-900 hover:bg-slate-800 rounded-xl border border-slate-800 text-left flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      <span className="text-base">{bm.icon}</span>
                      <span className="text-xs font-medium text-slate-200 truncate">{bm.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 3. AI LIVE CODE & APP BUILDER */}
            {activeTab === 'code' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-cyan-300">{appTitle}</span>
                    <span className="text-[10px] bg-cyan-950 text-cyan-400 border border-cyan-500/30 px-2 py-0.5 rounded uppercase">
                      {codeLanguage}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="px-2.5 py-1 bg-slate-800 hover:bg-slate-750 text-xs text-slate-300 rounded-lg flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>{copiedCode ? 'कॉपी हो गया' : 'कोड कॉपी'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadCode}
                      className="px-2.5 py-1 bg-slate-800 hover:bg-slate-750 text-xs text-slate-300 rounded-lg flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      <span>.html डाउनलोड</span>
                    </button>
                  </div>
                </div>

                {/* Preset Starter Apps */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  <span className="text-[11px] text-slate-400 shrink-0">ऐप्स बनाएं:</span>
                  <button
                    type="button"
                    onClick={() => loadTemplate('timer')}
                    className="text-[10px] bg-slate-900 hover:bg-slate-800 text-cyan-300 px-2.5 py-1 rounded-lg border border-slate-800 shrink-0 cursor-pointer"
                  >
                    ⏱️ Pomodoro Timer
                  </button>
                  <button
                    type="button"
                    onClick={() => loadTemplate('game')}
                    className="text-[10px] bg-slate-900 hover:bg-slate-800 text-cyan-300 px-2.5 py-1 rounded-lg border border-slate-800 shrink-0 cursor-pointer"
                  >
                    🎮 Tic-Tac-Toe
                  </button>
                  <button
                    type="button"
                    onClick={() => loadTemplate('weather')}
                    className="text-[10px] bg-slate-900 hover:bg-slate-800 text-cyan-300 px-2.5 py-1 rounded-lg border border-slate-800 shrink-0 cursor-pointer"
                  >
                    ⛅ Weather App
                  </button>
                  <button
                    type="button"
                    onClick={() => onSendChatMessage('चिक्की मेरे लिए एक नया मजेदार ऐप कोड करो')}
                    className="text-[10px] bg-gradient-to-r from-cyan-600 to-blue-600 text-white px-2.5 py-1 rounded-lg shrink-0 cursor-pointer flex items-center gap-1"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>AI से नया ऐप बनवाएं</span>
                  </button>
                </div>

                {/* Code & Live Preview Split */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {/* Code Box */}
                  <div className="relative">
                    <textarea
                      value={sourceCode}
                      onChange={(e) => setSourceCode(e.target.value)}
                      rows={10}
                      className="w-full font-mono text-[11px] bg-slate-950 border border-slate-800 rounded-xl p-3 text-cyan-200/90 focus:outline-none focus:border-cyan-500 leading-relaxed resize-none"
                    />
                  </div>

                  {/* Live Rendered Sandbox */}
                  <div className="relative rounded-xl overflow-hidden border border-slate-800 bg-slate-950 min-h-[220px]">
                    <div className="absolute top-2 right-2 z-10 text-[9px] bg-slate-900/90 text-cyan-300 border border-cyan-500/30 px-2 py-0.5 rounded shadow">
                      Live App Sandbox
                    </div>
                    <iframe
                      srcDoc={sourceCode}
                      title="Live App Sandbox"
                      sandbox="allow-scripts allow-modals"
                      className="w-full h-full min-h-[220px] border-none bg-white/5"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 4. WHATSAPP MESSENGER */}
            {activeTab === 'whatsapp' && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">फ़ोन नंबर (Country code के साथ):</label>
                    <input
                      type="text"
                      value={waPhone}
                      onChange={(e) => setWaPhone(e.target.value)}
                      placeholder="उदा. 919876543210"
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-400"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] text-slate-400 mb-1">संदेश (Message):</label>
                    <input
                      type="text"
                      value={waMessage}
                      onChange={(e) => setWaMessage(e.target.value)}
                      placeholder="भेजने के लिए संदेश लिखें..."
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-400"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <p className="text-[11px] text-slate-400">
                    आप चिक्की को बोलकर भी संदेश तैयार कर सकते हैं ("WhatsApp में संदेश भेजो")।
                  </p>
                  <button
                    type="button"
                    onClick={handleOpenWhatsApp}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-xs rounded-xl flex items-center gap-1.5 cursor-pointer shadow-lg shadow-emerald-950"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>WhatsApp में भेजें</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
