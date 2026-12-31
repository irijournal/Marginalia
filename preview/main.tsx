import { createRoot } from 'react-dom/client';
import '../src/ui/styles.css';
import World from '../src/ui/World';
import { useHashes } from '../src/lib/router';

useHashes();
createRoot(document.getElementById('root')!).render(<World />);
