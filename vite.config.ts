import { sveltekit } from '@sveltejs/kit/vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [sveltekit()],
	// Unit tests mount components, so `svelte` must resolve to its browser build;
	// the server one turns lifecycle functions such as onMount into no-ops.
	resolve: process.env.VITEST ? { conditions: ['browser'] } : undefined,
	envPrefix: ['VITE_', 'PUBLIC_'],
	build: {
		minify: 'esbuild',
		target: 'es2020',
		cssMinify: true,
	},
	test: {
		globals: true,
		environment: 'happy-dom',
		include: ['tests/unit/**/*.{js,ts}', 'tests/integration/**/*.{js,ts}'],
		setupFiles: ['tests/setup.js'],
		deps: {
			optimizer: {
				web: {
					include: ['@testing-library/svelte']
				}
			}
		}
	}
});
