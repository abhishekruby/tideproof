import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Toy } from './toy';

// Local toy page (no Devvit): practice on the hand-tuned sample day.
const root = document.getElementById('root');
if (root)
  createRoot(root).render(
    <StrictMode>
      <Toy />
    </StrictMode>
  );
