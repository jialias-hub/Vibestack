'use client';

import { useState } from 'react';
import { ProjectCard } from './components/ProjectCard';

export default function Home() {
  const [requirement, setRequirement] = useState('');
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    
    try {
      const response = await fetch('/api/vibestack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requirement })
      });
      
      const rawText = await response.text();
      let data;
      try {
        data = JSON.parse(rawText);
      } catch (parseError) {
        throw new Error(`API 返回非 JSON: ${rawText.slice(0, 120)}...`);
      }
      if (!response.ok || data?.error) {
        throw new Error(data?.error || '生成失败，请稍后再试');
      }
      setResults(data);
    } catch (error) {
      console.error('Error:', error);
      setResults(null);
      setError(error?.message || '生成失败，请稍后再试');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container mx-auto px-4 py-12">
      <header className="text-center mb-16">
        <h1 className="text-5xl font-bold bg-gradient-to-r from-indigo-600 to-purple-600 bg-clip-text text-transparent mb-4">
          VibeStack AI
        </h1>
        <p className="text-xl text-gray-600 max-w-2xl mx-auto">
          输入你的创业想法，秒级获取 GitHub 优质项目与可执行技术方案
        </p>
      </header>

      <main className="max-w-4xl mx-auto">
        <form onSubmit={handleSubmit} className="mb-12">
          <div className="flex gap-4">
            <input
              type="text"
              value={requirement}
              onChange={(e) => setRequirement(e.target.value)}
              placeholder="例如：AI 智能客服系统"
              className="flex-1 px-6 py-4 rounded-xl border border-gray-300 focus:ring-2 focus:ring-purple-500 focus:border-transparent text-lg"
              required
            />
            <button
              type="submit"
              disabled={loading}
              className="px-8 py-4 bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-xl hover:opacity-90 transition-all font-medium text-lg"
            >
              {loading ? '生成中...' : '生成方案'}
            </button>
          </div>
        </form>

        {error && (
          <div className="mb-8 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-red-700">
            {error}
          </div>
        )}

        {results && (
          <div className="space-y-10">
            {/* 精选开源项目 */}
            <div>
              <h2 className="text-2xl font-bold text-gray-900 mb-6">精选开源项目</h2>
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {(Array.isArray(results.projects) ? results.projects : []).map((project, index) => (
                  <ProjectCard key={`${project.name}-${index}`} project={project} index={index + 1} />
                ))}
              </div>
              {(!results.projects || results.projects.length === 0) && (
                <p className="mt-4 text-sm text-gray-500">暂无匹配项目，请尝试调整筛选条件。</p>
              )}
            </div>

            {/* 技术栈组合方案 */}
            <div className="bg-white p-8 rounded-2xl shadow-lg border border-gray-100 space-y-6">
              <h2 className="text-2xl font-bold text-gray-900 mb-6">技术栈组合方案</h2>
              <div className="bg-gray-50 p-6 rounded-xl">
                <p className="text-gray-800 text-lg font-mono">{results.techStack}</p>
              </div>
              <div className="grid gap-6 md:grid-cols-2">
                <div className="space-y-3">
                  <p className="text-sm text-gray-500">语义洞察</p>
                  <p className="text-gray-800 text-base leading-relaxed">{results.sceneExplanation}</p>
                </div>
                {results.compositionIntent && (
                  <div className="space-y-2">
                    <p className="text-sm text-gray-500">Composition Intent</p>
                    {['primaryScenario', 'solutionShape', 'integrationMode'].map((key) => (
                      results.compositionIntent[key] ? (
                        <div key={key} className="text-gray-800 text-sm">
                          <span className="font-semibold">{key}: </span>
                          <span>{results.compositionIntent[key]}</span>
                        </div>
                      ) : null
                    ))}
                  </div>
                )}
              </div>
              <div className="space-y-2">
                <p className="text-sm text-gray-500">Next Gaps / 场景差距</p>
                <pre className="bg-gray-900 text-green-200 p-4 rounded-xl text-sm leading-relaxed whitespace-pre-wrap">
                  {results.nextGaps}
                </pre>
              </div>
            </div>

            {/* Vibe Coding 开发指令 */}
            <div className="bg-gray-900 p-8 rounded-2xl">
              <h2 className="text-2xl font-bold text-white mb-6">Vibe Coding 开发指令</h2>
              <pre className="bg-black text-green-400 p-6 rounded-xl overflow-x-auto text-sm leading-relaxed">
                {results.vibePrompt}
              </pre>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
