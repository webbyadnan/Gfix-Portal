import { useEffect, useRef, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import { Bold, Italic, List, ListOrdered, Code, Quote, ChevronDown } from 'lucide-react';
import './RichTextEditor.css';

interface RichTextEditorProps {
  content: string;
  onChange: (content: string) => void;
  placeholder?: string;
  disabled?: boolean;
}

type HeadingLevel = 1 | 2 | 3;

const TEXT_STYLES = [
  { label: 'Paragraph',   value: 'paragraph'  },
  { label: 'Heading 1',   value: 'h1'         },
  { label: 'Heading 2',   value: 'h2'         },
  { label: 'Heading 3',   value: 'h3'         },
];

function getActiveStyle(editor: any): string {
  if (editor.isActive('heading', { level: 1 })) return 'h1';
  if (editor.isActive('heading', { level: 2 })) return 'h2';
  if (editor.isActive('heading', { level: 3 })) return 'h3';
  return 'paragraph';
}

function applyStyle(editor: any, value: string) {
  if (value === 'paragraph') {
    editor.chain().focus().setParagraph().run();
  } else {
    const level = parseInt(value.slice(1)) as HeadingLevel;
    editor.chain().focus().toggleHeading({ level }).run();
  }
}

const COLORS = [
  { label: 'Default', value: '' },
  { label: 'Red',     value: '#ef4444' },
  { label: 'Orange',  value: '#f97316' },
  { label: 'Green',   value: '#22c55e' },
  { label: 'Blue',    value: '#3b82f6' },
  { label: 'Purple',  value: '#a855f7' },
];

const MenuBar = ({ editor }: { editor: any }) => {
  const [styleOpen, setStyleOpen] = useState(false);
  const [colorOpen, setColorOpen] = useState(false);
  const styleRef  = useRef<HTMLDivElement>(null);
  const colorRef  = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (styleRef.current && !styleRef.current.contains(e.target as Node)) setStyleOpen(false);
      if (colorRef.current && !colorRef.current.contains(e.target as Node)) setColorOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  if (!editor) return null;

  const activeStyle = getActiveStyle(editor);
  const activeStyleLabel = TEXT_STYLES.find(s => s.value === activeStyle)?.label ?? 'Paragraph';

  return (
    <div className="tiptap-toolbar">
      {/* Text style dropdown */}
      <div className="tiptap-style-picker" ref={styleRef}>
        <button
          type="button"
          className="tiptap-style-btn"
          onClick={() => { setStyleOpen(o => !o); setColorOpen(false); }}
          title="Text style"
        >
          {activeStyleLabel} <ChevronDown size={12} />
        </button>
        {styleOpen && (
          <div className="tiptap-style-menu">
            {TEXT_STYLES.map(s => (
              <button
                key={s.value}
                type="button"
                className={`tiptap-style-item tiptap-style-item--${s.value}${activeStyle === s.value ? ' is-active' : ''}`}
                onClick={() => { applyStyle(editor, s.value); setStyleOpen(false); }}
              >
                {s.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="tiptap-divider" />

      {/* Bold */}
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleBold().run()}
        className={`tiptap-toolbar-btn ${editor.isActive('bold') ? 'is-active' : ''}`}
        title="Bold (Ctrl+B)"
      >
        <Bold size={16} />
      </button>

      {/* Italic */}
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleItalic().run()}
        className={`tiptap-toolbar-btn ${editor.isActive('italic') ? 'is-active' : ''}`}
        title="Italic (Ctrl+I)"
      >
        <Italic size={16} />
      </button>

      <div className="tiptap-divider" />

      {/* Lists */}
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleBulletList().run()}
        className={`tiptap-toolbar-btn ${editor.isActive('bulletList') ? 'is-active' : ''}`}
        title="Bullet List"
      >
        <List size={16} />
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
        className={`tiptap-toolbar-btn ${editor.isActive('orderedList') ? 'is-active' : ''}`}
        title="Ordered List"
      >
        <ListOrdered size={16} />
      </button>

      <div className="tiptap-divider" />

      {/* Blockquote */}
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleBlockquote().run()}
        className={`tiptap-toolbar-btn ${editor.isActive('blockquote') ? 'is-active' : ''}`}
        title="Blockquote"
      >
        <Quote size={16} />
      </button>

      {/* Code block */}
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleCodeBlock().run()}
        className={`tiptap-toolbar-btn ${editor.isActive('codeBlock') ? 'is-active' : ''}`}
        title="Code Block"
      >
        <Code size={16} />
      </button>

      <div className="tiptap-divider" />

      {/* Text color picker */}
      <div className="tiptap-color-picker" ref={colorRef}>
        <button
          type="button"
          className="tiptap-toolbar-btn tiptap-color-btn"
          onClick={() => { setColorOpen(o => !o); setStyleOpen(false); }}
          title="Text color"
        >
          <span className="tiptap-color-swatch" style={{ background: 'currentColor' }} />
          <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.02em' }}>A</span>
          <ChevronDown size={10} />
        </button>
        {colorOpen && (
          <div className="tiptap-color-menu">
            {COLORS.map(c => (
              <button
                key={c.value}
                type="button"
                className="tiptap-color-item"
                title={c.label}
                onClick={() => {
                  if (c.value === '') {
                    editor.chain().focus().unsetMark('textStyle').run();
                  } else {
                    editor.chain().focus().run();
                    // Inline style via mark — works with StarterKit marks
                    const { from, to } = editor.state.selection;
                    if (from !== to) {
                      editor.chain().focus().setMark('textStyle', { style: `color:${c.value}` }).run();
                    } else {
                      editor.chain().focus().selectAll().setMark('textStyle', { style: `color:${c.value}` }).run();
                    }
                  }
                  setColorOpen(false);
                }}
              >
                {c.value ? (
                  <span className="tiptap-color-dot" style={{ background: c.value }} />
                ) : (
                  <span className="tiptap-color-dot tiptap-color-dot--reset">✕</span>
                )}
                <span>{c.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export function RichTextEditor({ content, onChange, placeholder = 'Write something...', disabled = false }: RichTextEditorProps) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Placeholder.configure({ placeholder }),
    ],
    content,
    editable: !disabled,
    onUpdate: ({ editor }) => {
      const html = editor.isEmpty ? '' : editor.getHTML();
      onChange(html);
    },
    editorProps: {
      // dir="auto" makes each paragraph's direction follow its content, so
      // Urdu/Arabic text renders right-to-left while English stays left-to-right.
      attributes: { class: 'tiptap-editor-content', dir: 'auto' },
    },
  });

  useEffect(() => {
    if (!editor) return;
    const currentHTML = editor.getHTML();
    if (content !== currentHTML) {
      if (content === '' && (currentHTML === '<p></p>' || editor.isEmpty)) return;
      editor.commands.setContent(content);
    }
  }, [content, editor]);

  return (
    <div className={`tiptap-wrapper${disabled ? ' tiptap-wrapper--disabled' : ''}`}>
      <MenuBar editor={editor} />
      <EditorContent editor={editor} />
    </div>
  );
}
