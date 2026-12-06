import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import './lib/install'; // capture the install prompt as early as possible
import './styles/index.css';
import { startUpdates } from './lib/update';
import { resumeTabletHub } from './lib/nativeHub';

startUpdates();
resumeTabletHub();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
