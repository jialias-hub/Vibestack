export function ProjectCard({ project, index }) {
  return (
    <div className="bg-white p-6 rounded-2xl shadow-lg border border-gray-100 hover:shadow-xl transition-all duration-300">
      <div className="flex justify-between items-start mb-4">
        <span className="text-sm font-bold bg-indigo-100 text-indigo-800 px-3 py-1.5 rounded-full">
          #{index}
        </span>
        <span className="text-sm bg-amber-100 text-amber-800 px-3 py-1.5 rounded-full flex items-center">
          <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mr-1" viewBox="0 0 20 20" fill="currentColor">
            <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
          </svg>
          {project.stars.toLocaleString()}
        </span>
      </div>
      
      <h3 className="font-bold text-lg text-gray-900 mb-3 line-clamp-1">
        <a href={project.url} target="_blank" rel="noopener noreferrer" className="hover:text-indigo-600 transition-colors">
          {project.name}
        </a>
      </h3>
      
      <p className="text-gray-600 text-sm mb-4 line-clamp-3 min-h-[60px]">
        {project.description || '无项目描述'}
      </p>
      
      <div className="flex flex-wrap gap-2 mb-4">
        {project.language && (
          <span className="text-xs bg-gray-100 text-gray-800 px-2.5 py-1 rounded-full">
            {project.language}
          </span>
        )}
        <span className={`text-xs px-2.5 py-1 rounded-full ${
          project.license === 'MIT' || project.license === 'Apache-2.0' 
            ? 'bg-green-100 text-green-800' 
            : 'bg-red-100 text-red-800'
        }`}>
          {project.license}
        </span>
      </div>
      
      <div className="space-y-3">
        <div className="flex justify-between items-center">
          <span className="text-gray-500 text-sm">综合评分</span>
          <span className="font-bold text-lg bg-gradient-to-r from-indigo-600 to-purple-600 bg-clip-text text-transparent">
            {project.totalScore}/10
          </span>
        </div>
        
        {project.risks !== '无' && (
          <div className="flex items-start text-xs text-red-600 bg-red-50 p-3 rounded-xl">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mr-2 mt-0.5" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
            </svg>
            {project.risks}
          </div>
        )}
      </div>
    </div>
  );
}