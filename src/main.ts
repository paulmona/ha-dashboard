import { mount } from 'svelte';
import './app.css';
import App from './App.svelte';

declare global { interface Window { __appStarted?: boolean } }

window.__appStarted = true;
const app = mount(App, { target: document.getElementById('app')! });
document.getElementById('boot')?.remove();

export default app;
