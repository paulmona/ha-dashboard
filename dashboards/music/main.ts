import { mount } from 'svelte';
import '$shared/theme.css';
import App from './App.svelte';
import { reloadOnNewBuild } from '$shared/update';

declare global { interface Window { __appStarted?: boolean } }

window.__appStarted = true;
const app = mount(App, { target: document.getElementById('app')! });
reloadOnNewBuild(import.meta.url);
document.getElementById('boot')?.remove();

export default app;
