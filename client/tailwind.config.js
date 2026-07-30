/** @type {import('tailwindcss').Config} */
export default {
    darkMode: ["class"],
    content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
  	extend: {
  		colors: {
  			background: 'var(--background)',
  			foreground: 'var(--foreground)',
  			card: {
  				DEFAULT: 'var(--card)',
  				foreground: 'var(--card-foreground)'
  			},
  			popover: {
  				DEFAULT: 'var(--popover)',
  				foreground: 'var(--popover-foreground)'
  			},
  			primary: {
  				DEFAULT: 'var(--primary)',
  				foreground: 'var(--primary-foreground)'
  			},
  			secondary: {
  				DEFAULT: 'var(--secondary)',
  				foreground: 'var(--secondary-foreground)'
  			},
  			muted: {
  				DEFAULT: 'var(--muted)',
  				foreground: 'var(--muted-foreground)'
  			},
  			// shadcn's `accent` means "muted hover surface", NOT the brand colour.
  			// It was mapped to var(--accent), which in this codebase is brand blue,
  			// so every `bg-accent` hover state rendered saturated blue-on-white
  			// instead of a subtle grey. The brand colour is available as `primary`.
  			accent: {
  				DEFAULT: 'var(--surface-hover)',
  				foreground: 'var(--accent-foreground)'
  			},
  			// Escape hatch for the few places that genuinely want brand blue via a
  			// utility class rather than through `primary`.
  			brand: {
  				DEFAULT: 'var(--accent)',
  				hover: 'var(--accent-hover)',
  				muted: 'var(--accent-muted)'
  			},
  			destructive: {
  				DEFAULT: 'var(--destructive)',
  				foreground: 'var(--destructive-foreground)'
  			},
  			border: 'var(--border)',
  			input: 'var(--input)',
  			ring: 'var(--ring)',
  			chart: {
  				'1': 'var(--chart-1)',
  				'2': 'var(--chart-2)',
  				'3': 'var(--chart-3)',
  				'4': 'var(--chart-4)',
  				'5': 'var(--chart-5)'
  			},
  			sidebar: {
  				DEFAULT: 'var(--sidebar)',
  				foreground: 'var(--sidebar-foreground)',
  				primary: 'var(--sidebar-primary)',
  				'primary-foreground': 'var(--sidebar-primary-foreground)',
  				accent: 'var(--sidebar-accent)',
  				'accent-foreground': 'var(--sidebar-accent-foreground)',
  				border: 'var(--sidebar-border)',
  				ring: 'var(--sidebar-ring)'
  			},
  			// Chat used to hardcode a pure-black palette here, so it stayed dark
  			// even in light mode and read as a bolted-on section rather than part
  			// of the product. Now aliased to the shared tokens like everything else.
  			chat: {
  				bg: 'var(--bg-base)',
  				surface: 'var(--bg-surface)',
  				card: 'var(--bg-surface-2)',
  				border: 'var(--border)',
  				primary: 'var(--accent)',
  				accent: 'var(--accent)',
  				success: 'var(--success)',
  				danger: 'var(--danger)',
  				text: 'var(--text-primary)',
  				'muted': 'var(--text-secondary)',
  				'subtle': 'var(--text-tertiary)',
  				hover: 'var(--bg-surface-3)',
  			}
  		},
  		borderRadius: {
  			lg: 'var(--radius)',
  			md: 'calc(var(--radius) - 2px)',
  			sm: 'calc(var(--radius) - 4px)'
  		},
  		fontFamily: {
  			display: ['Geist Variable', 'system-ui', 'sans-serif'],
  		},
  		// Semantic spacing on the shared 4px grid. Use these for shell/layout
  		// rhythm (p-page, gap-card) so every surface lines up; Tailwind's numeric
  		// scale remains available for one-off local spacing.
  		spacing: {
  			page: 'var(--pad-page)',
  			card: 'var(--pad-card)',
  			section: 'var(--gutter-section)',
  		},
  		boxShadow: {
  			'chat-bubble': '0 2px 8px rgba(0,0,0,0.2), 0 1px 2px rgba(0,0,0,0.1)',
  			'chat-glass': '0 8px 32px rgba(0,0,0,0.3), 0 1px 2px rgba(0,0,0,0.1)',
  			'chat-elevated': '0 4px 24px rgba(0,0,0,0.25), 0 1px 4px rgba(0,0,0,0.1)',
  			'chat-glow': '0 0 20px rgba(37,99,235,0.15)',
  		},
  		animation: {
  			'shimmer': 'shimmer 2s ease-in-out infinite',
  			'float': 'float 3s ease-in-out infinite',
  			'pulse-dot': 'pulse-dot 1.4s ease-in-out infinite',
  			'fade-in': 'fade-in 0.2s ease-out',
  			'slide-up': 'slide-up 0.3s ease-out',
  		},
  		keyframes: {
  			shimmer: {
  				'0%': { backgroundPosition: '-200% 0' },
  				'100%': { backgroundPosition: '200% 0' },
  			},
  			float: {
  				'0%, 100%': { transform: 'translateY(0)' },
  				'50%': { transform: 'translateY(-6px)' },
  			},
  			'pulse-dot': {
  				'0%, 60%, 100%': { transform: 'translateY(0)', opacity: 0.4 },
  				'30%': { transform: 'translateY(-4px)', opacity: 1 },
  			},
  			'fade-in': {
  				'0%': { opacity: 0, transform: 'translateY(8px) scale(0.98)' },
  				'100%': { opacity: 1, transform: 'translateY(0) scale(1)' },
  			},
  			'slide-up': {
  				'0%': { opacity: 0, transform: 'translateY(12px)' },
  				'100%': { opacity: 1, transform: 'translateY(0)' },
  			},
  		},
  	}
  },
  plugins: [require("tailwindcss-animate")],
}
