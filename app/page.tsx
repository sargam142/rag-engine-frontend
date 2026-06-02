'use client';
import { useState, useRef } from 'react';

interface Source {
  index: number;
  source_file: string;
  page: number;
  snippet: string;
}

interface Message {
  role: 'user' | 'assistant';
  content: string;
  sources?: Source[];
}

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadResult(null);
    const form = new FormData();
    form.append('file', file);
    try {
      const res = await fetch('https://rag-engine-backend-yeh9.onrender.com/ingest', { method: 'POST', body: form });
      const data = await res.json();
      setUploadResult('✅ ' + data.original_filename + ' — ' + data.chunks_created + ' chunks indexed');
    } catch {
      setUploadResult('❌ Upload failed');
    } finally {
      setUploading(false);
    }
  }

  async function handleQuery() {
    if (!question.trim() || loading) return;
    const q = question.trim();
    setQuestion('');
    setMessages(prev => [...prev, { role: 'user', content: q }]);
    setLoading(true);
    let answer = '';
    let sources: Source[] = [];
    setMessages(prev => [...prev, { role: 'assistant', content: '', sources: [] }]);
    try {
      const res = await fetch('https://rag-engine-backend-yeh9.onrender.com/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q }),
      });
      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const lines = decoder.decode(value).split('\n');
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const data = line.slice(6);
          if (data === '[DONE]') break;
          try {
            const parsed = JSON.parse(data);
            if (parsed.type === 'sources') sources = parsed.sources;
            if (parsed.type === 'token') {
              answer += parsed.content;
              setMessages(prev => {
                const updated = [...prev];
                updated[updated.length - 1] = { role: 'assistant', content: answer, sources };
                return updated;
              });
            }
          } catch {}
        }
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-gray-950 text-gray-100 flex flex-col">
      <header className="border-b border-gray-800 px-6 py-4 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">📄 RAG Engine</h1>
          <p className="text-xs text-gray-400">Upload documents, ask questions</p>
        </div>
        <div className="flex items-center gap-3">
          {uploadResult && <span className="text-sm text-gray-300">{uploadResult}</span>}
          <label className="cursor-pointer bg-indigo-600 hover:bg-indigo-500 text-white text-sm px-4 py-2 rounded-lg transition">
            {uploading ? 'Uploading...' : '+ Upload Document'}
            <input ref={fileRef} type="file" accept=".pdf,.docx,.txt,.md" className="hidden" onChange={handleUpload} />
          </label>
        </div>
      </header>
      <div className="flex-1 overflow-y-auto px-4 py-6 space-y-6 max-w-3xl mx-auto w-full">
        {messages.length === 0 && (
          <div className="text-center text-gray-500 mt-20">
            <p className="text-4xl mb-4">🔍</p>
            <p className="text-lg font-medium text-gray-300">Upload a document and start asking questions</p>
            <p className="text-sm mt-2">Supports PDF, DOCX, TXT, and Markdown</p>
          </div>
        )}
        {messages.map((msg, i) => (
          <div key={i} className={"flex " + (msg.role === 'user' ? 'justify-end' : 'justify-start')}>
            <div className={"max-w-2xl rounded-2xl px-4 py-3 " + (msg.role === 'user' ? 'bg-indigo-600 text-white' : 'bg-gray-800 text-gray-100')}>
              <p className="whitespace-pre-wrap">{msg.content || (loading && i === messages.length - 1 ? '...' : '')}</p>
              {msg.sources && msg.sources.length > 0 && (
                <div className="mt-3 pt-3 border-t border-gray-600 space-y-2">
                  <p className="text-xs text-gray-400 font-semibold">SOURCES</p>
                  {msg.sources.map(s => (
                    <div key={s.index} className="text-xs text-gray-300 bg-gray-700 rounded-lg p-2">
                      <span className="font-semibold text-indigo-400">[{s.index}]</span> {s.source_file} · page {s.page + 1}
                      <p className="text-gray-400 mt-1">{s.snippet}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="border-t border-gray-800 px-4 py-4">
        <div className="max-w-3xl mx-auto flex gap-3">
          <input
            className="flex-1 bg-gray-800 text-white rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-indigo-500 placeholder-gray-500"
            placeholder="Ask a question about your documents..."
            value={question}
            onChange={e => setQuestion(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleQuery()}
          />
          <button
            onClick={handleQuery}
            disabled={loading || !question.trim()}
            className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white px-5 py-3 rounded-xl text-sm font-medium transition"
          >
            {loading ? '...' : 'Ask'}
          </button>
        </div>
      </div>
    </main>
  );
}
