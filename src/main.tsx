import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/base.css';
import './styles/layout.css';
import './styles/components.css';
import './styles/pages.css';
import './styles/editor.css';
import './styles/markdown.css';
import './styles/static.css';
import './styles/ai.css';
import './styles/preview.css';
import './styles/add-content.css';
import './styles/import.css';

createRoot(document.getElementById('root')!).render(<App />);
