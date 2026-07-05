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
  			accent: {
  				DEFAULT: 'var(--accent)',
  				foreground: 'var(--accent-foreground)'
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
  			chat: {
  				bg: '#000000',
  				surface: '#09090B',
  				card: '#18181B',
  				border: 'rgba(255,255,255,0.06)',
  				primary: '#10B981',
  				accent: '#3B82F6',
  				success: '#22C55E',
  				danger: '#EF4444',
  				text: '#FAFAFA',
  				'muted': '#A1A1AA',
  				'subtle': '#52525B',
  				hover: 'rgba(255,255,255,0.04)',
  			}
  		},
  		borderRadius: {
  			lg: 'var(--radius)',
  			md: 'calc(var(--radius) - 2px)',
  			sm: 'calc(var(--radius) - 4px)'
  		},
  		fontFamily: {
  			display: ['Inter', 'system-ui', 'sans-serif'],
  		},
  		boxShadow: {
  			'chat-bubble': '0 2px 8px rgba(0,0,0,0.2), 0 1px 2px rgba(0,0,0,0.1)',
  			'chat-glass': '0 8px 32px rgba(0,0,0,0.3), 0 1px 2px rgba(0,0,0,0.1)',
  			'chat-elevated': '0 4px 24px rgba(0,0,0,0.25), 0 1px 4px rgba(0,0,0,0.1)',
  			'chat-glow': '0 0 20px rgba(255,138,61,0.15)',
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
