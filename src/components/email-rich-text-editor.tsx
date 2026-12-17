// Developed by Builtify.

import { Color } from '@tiptap/extension-color';
import Highlight from '@tiptap/extension-highlight';
import Image from '@tiptap/extension-image';
import Link from '@tiptap/extension-link';
import TextAlign from '@tiptap/extension-text-align';
import { TextStyle } from '@tiptap/extension-text-style';
import Underline from '@tiptap/extension-underline';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { api } from '@vomp/sdk';
import { useEffect, useMemo, useRef, useState } from 'react';

import { ADMIN_MEDIA_IMAGE_MAX_BYTES } from '@vomp/types';

import {
  BUTTON_PRESET_LABEL,
  DIVIDER_STYLE,
  EMAIL_SNIPPETS,
  buildButtonHtml,
  buildHeroHtml,
  normalizeLinkHref,
  type BlockAlign,
  type ButtonPreset,
} from '@/lib/email-blocks';
import { uploadToPresignedUrl } from '@/lib/upload';
import { toErrorMessage } from '@/lib/errors';
import { useToast } from '@/lib/toast';

interface EmailRichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholders: string[];
}

type EditorMode = 'visual' | 'html' | 'preview';
type PreviewWidth = 'desktop' | 'mobile';

const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp';

/** Only https / mailto / tel links survive backend sanitization. */
function isSafeLinkUrl(url: string): boolean {
  return /^https:\/\//i.test(url) || /^mailto:/i.test(url) || /^tel:/i.test(url);
}

// Preserve inline `style` on links so button anchors keep their presentation
// through the editor's schema (the backend sanitizer allow-lists the same
// properties).
const StyledLink = Link.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      style: { default: null },
    };
  },
});

// Preserve `style` / `width` / `height` on images so hero and inline images
// keep their sizing through the editor's schema.
const StyledImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      style: { default: null },
      width: { default: null },
      height: { default: null },
    };
  },
});

export function EmailRichTextEditor({
  value,
  onChange,
  placeholders,
}: EmailRichTextEditorProps): JSX.Element {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const heroFileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [heroUploading, setHeroUploading] = useState(false);
  const [mode, setMode] = useState<EditorMode>('visual');
  const [previewWidth, setPreviewWidth] = useState<PreviewWidth>('desktop');
  const [panel, setPanel] = useState<null | 'link' | 'button' | 'hero'>(null);
  const [linkUrl, setLinkUrl] = useState('');
  const [button, setButton] = useState<{
    text: string;
    url: string;
    align: BlockAlign;
    preset: ButtonPreset;
  }>({ text: 'Get best price for you', url: '', align: 'center', preset: 'gold' });
  const [hero, setHero] = useState<{
    imageUrl: string;
    title: string;
    subtitle: string;
    buttonText: string;
    buttonUrl: string;
    backgroundColor: string;
  }>({
    imageUrl: '',
    title: '',
    subtitle: '',
    buttonText: 'Get best price for you',
    buttonUrl: '',
    backgroundColor: '#f6eef2',
  });

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        horizontalRule: { HTMLAttributes: { style: DIVIDER_STYLE } },
      }),
      Underline,
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      StyledLink.configure({
        openOnClick: false,
        autolink: false,
        protocols: ['https', 'mailto', 'tel'],
        HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' },
      }),
      StyledImage.configure({ inline: false }),
    ],
    content: value,
    editorProps: {
      attributes: {
        class:
          'prose prose-sm max-w-none min-h-[220px] rounded-b-lg border border-t-0 border-slate-300 bg-white px-4 py-3 focus:outline-none',
      },
    },
    onUpdate: ({ editor: instance }) => onChange(instance.getHTML()),
  });

  // Re-sync when the external value changes for a different template (e.g. the
  // modal is reused for another row). Only relevant in visual mode; HTML mode
  // edits the same value directly. Avoids clobbering in-flight typing.
  useEffect(() => {
    if (!editor || mode !== 'visual') return;
    if (value !== editor.getHTML()) {
      editor.commands.setContent(value, { emitUpdate: false });
    }
  }, [editor, value, mode]);

  const previewDoc = useMemo(() => buildPreviewDocument(value), [value]);

  if (!editor) {
    return <div className="min-h-[260px] rounded-lg border border-slate-300 bg-slate-50" />;
  }

  function switchMode(next: EditorMode) {
    if (next === mode) return;
    // Load the latest value into the visual editor when returning to it.
    if (next === 'visual') {
      editor!.commands.setContent(value || '', { emitUpdate: false });
    }
    setPanel(null);
    setMode(next);
  }

  function insertHtml(html: string) {
    editor!.chain().focus().insertContent(html).run();
  }

  function insertPlaceholder(name: string) {
    if (!name) return;
    editor!.chain().focus().insertContent({ type: 'text', text: `<${name}>` }).run();
  }

  function applyLink() {
    const url = linkUrl.trim();
    if (!url) {
      editor!.chain().focus().unsetLink().run();
    } else if (!isSafeLinkUrl(url)) {
      // The backend sanitizer is the source of truth, but reject unsafe schemes
      // here so the admin isn't surprised when an applied link is later stripped.
      toast({ tone: 'error', title: 'Links must start with https://, mailto: or tel:' });
      return;
    } else {
      editor!.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
    }
    setPanel(null);
    setLinkUrl('');
  }

  function applyButton() {
    const href = normalizeLinkHref(button.url);
    if (!href) {
      toast({
        tone: 'error',
        title: 'Button URL must be https://, mailto:, tel: or a <placeholder>.',
      });
      return;
    }
    insertHtml(
      buildButtonHtml({ text: button.text, href, align: button.align, preset: button.preset }),
    );
    setPanel(null);
  }

  function applyHero() {
    const buttonHref = hero.buttonUrl.trim() ? normalizeLinkHref(hero.buttonUrl) : null;
    if (hero.buttonText.trim() && hero.buttonUrl.trim() && !buttonHref) {
      toast({
        tone: 'error',
        title: 'Hero button URL must be https://, mailto:, tel: or a <placeholder>.',
      });
      return;
    }
    insertHtml(
      buildHeroHtml({
        imageUrl: hero.imageUrl,
        imageAlt: hero.title,
        title: hero.title,
        subtitle: hero.subtitle,
        buttonText: hero.buttonText,
        buttonHref,
        backgroundColor: hero.backgroundColor,
      }),
    );
    setPanel(null);
    setHero((prev) => ({ ...prev, imageUrl: '' }));
  }

  async function uploadImage(file: File): Promise<string> {
    if (file.size > ADMIN_MEDIA_IMAGE_MAX_BYTES) {
      throw new Error('Image must be 15 MB or smaller.');
    }
    const presigned = await api.adminPresignMediaUpload({
      kind: 'IMAGE',
      contentType: file.type,
      sizeBytes: file.size,
      fileName: file.name,
      purpose: 'EMAIL_TEMPLATE',
    });
    await uploadToPresignedUrl(file, presigned);
    const result = await api.adminFinalizeEmailImage({ mediaId: presigned.mediaId });
    return result.url;
  }

  async function handleImageSelected(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadImage(file);
      editor!.chain().focus().setImage({ src: url, alt: file.name }).run();
    } catch (err) {
      toast({ tone: 'error', title: toErrorMessage(err, 'Image upload failed.') });
    } finally {
      setUploading(false);
    }
  }

  async function handleHeroImageSelected(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setHeroUploading(true);
    try {
      const url = await uploadImage(file);
      setHero((prev) => ({ ...prev, imageUrl: url }));
    } catch (err) {
      toast({ tone: 'error', title: toErrorMessage(err, 'Image upload failed.') });
    } finally {
      setHeroUploading(false);
    }
  }

  return (
    <div>
      <div className="flex items-center gap-1 rounded-t-lg border border-slate-300 bg-slate-100 px-2 py-1.5">
        <ModeTab active={mode === 'visual'} onClick={() => switchMode('visual')}>
          Edit
        </ModeTab>
        <ModeTab active={mode === 'html'} onClick={() => switchMode('html')}>
          HTML
        </ModeTab>
        <ModeTab active={mode === 'preview'} onClick={() => switchMode('preview')}>
          Preview
        </ModeTab>
        {mode === 'preview' && (
          <div className="ml-auto flex items-center gap-1">
            <ToolbarButton
              label="Desktop preview"
              active={previewWidth === 'desktop'}
              onClick={() => setPreviewWidth('desktop')}
            >
              🖥 Desktop
            </ToolbarButton>
            <ToolbarButton
              label="Mobile preview"
              active={previewWidth === 'mobile'}
              onClick={() => setPreviewWidth('mobile')}
            >
              📱 Mobile
            </ToolbarButton>
          </div>
        )}
      </div>

      {mode === 'visual' && (
        <>
          <div className="flex flex-wrap items-center gap-1 border-x border-slate-300 bg-slate-50 px-2 py-1.5">
            <ToolbarButton label="Bold" active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()}>
              B
            </ToolbarButton>
            <ToolbarButton label="Italic" active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()}>
              <span className="italic">I</span>
            </ToolbarButton>
            <ToolbarButton label="Underline" active={editor.isActive('underline')} onClick={() => editor.chain().focus().toggleUnderline().run()}>
              <span className="underline">U</span>
            </ToolbarButton>
            <ToolbarDivider />
            <ToolbarButton label="Paragraph" active={editor.isActive('paragraph')} onClick={() => editor.chain().focus().setParagraph().run()}>
              P
            </ToolbarButton>
            <ToolbarButton label="Heading 1" active={editor.isActive('heading', { level: 1 })} onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}>
              H1
            </ToolbarButton>
            <ToolbarButton label="Heading 2" active={editor.isActive('heading', { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}>
              H2
            </ToolbarButton>
            <ToolbarButton label="Heading 3" active={editor.isActive('heading', { level: 3 })} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}>
              H3
            </ToolbarButton>
            <ToolbarDivider />
            <ToolbarButton label="Bullet list" active={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()}>
              • List
            </ToolbarButton>
            <ToolbarButton label="Numbered list" active={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
              1. List
            </ToolbarButton>
            <ToolbarDivider />
            <ToolbarButton label="Align left" active={editor.isActive({ textAlign: 'left' })} onClick={() => editor.chain().focus().setTextAlign('left').run()}>
              ⬅
            </ToolbarButton>
            <ToolbarButton label="Align center" active={editor.isActive({ textAlign: 'center' })} onClick={() => editor.chain().focus().setTextAlign('center').run()}>
              ⬌
            </ToolbarButton>
            <ToolbarButton label="Align right" active={editor.isActive({ textAlign: 'right' })} onClick={() => editor.chain().focus().setTextAlign('right').run()}>
              ➡
            </ToolbarButton>
            <ToolbarDivider />
            <label className="flex items-center gap-1 text-xs text-slate-600" title="Text colour">
              <span aria-hidden>A</span>
              <input
                type="color"
                className="h-6 w-6 cursor-pointer rounded border border-slate-300 bg-white p-0"
                onChange={(e) => editor.chain().focus().setColor(e.target.value).run()}
              />
            </label>
            <ToolbarButton label="Highlight" active={editor.isActive('highlight')} onClick={() => editor.chain().focus().toggleHighlight().run()}>
              <span className="bg-amber-200 px-0.5">H</span>
            </ToolbarButton>
            <ToolbarDivider />
            <ToolbarButton label="Add link" active={editor.isActive('link')} onClick={() => setPanel((p) => (p === 'link' ? null : 'link'))}>
              🔗 Link
            </ToolbarButton>
            <ToolbarButton label="Insert image" onClick={() => fileInputRef.current?.click()} disabled={uploading}>
              {uploading ? 'Uploading…' : '🖼 Image'}
            </ToolbarButton>
            <ToolbarButton label="Insert button" active={panel === 'button'} onClick={() => setPanel((p) => (p === 'button' ? null : 'button'))}>
              🔘 Button
            </ToolbarButton>
            <ToolbarButton label="Insert hero section" active={panel === 'hero'} onClick={() => setPanel((p) => (p === 'hero' ? null : 'hero'))}>
              🖼 Hero
            </ToolbarButton>
            <ToolbarButton label="Insert divider" onClick={() => editor.chain().focus().setHorizontalRule().run()}>
              — Divider
            </ToolbarButton>
            <ToolbarDivider />
            <ToolbarButton label="Undo" onClick={() => editor.chain().focus().undo().run()} disabled={!editor.can().undo()}>
              ↺
            </ToolbarButton>
            <ToolbarButton label="Redo" onClick={() => editor.chain().focus().redo().run()} disabled={!editor.can().redo()}>
              ↻
            </ToolbarButton>
            <ToolbarDivider />
            <select
              className="admin-select h-7 text-xs"
              value=""
              onChange={(e) => {
                const snippet = EMAIL_SNIPPETS.find((item) => item.id === e.target.value);
                if (snippet) insertHtml(snippet.build());
                e.target.value = '';
              }}
              title="Insert snippet"
            >
              <option value="">Insert snippet…</option>
              {EMAIL_SNIPPETS.map((snippet) => (
                <option key={snippet.id} value={snippet.id}>
                  {snippet.label}
                </option>
              ))}
            </select>
            {placeholders.length > 0 && (
              <select
                className="admin-select h-7 text-xs"
                value=""
                onChange={(e) => {
                  insertPlaceholder(e.target.value);
                  e.target.value = '';
                }}
                title="Insert placeholder"
              >
                <option value="">Insert placeholder…</option>
                {placeholders.map((name) => (
                  <option key={name} value={name}>
                    {`<${name}>`}
                  </option>
                ))}
              </select>
            )}
          </div>

          {panel === 'link' && (
            <div className="flex items-center gap-2 border-x border-slate-300 bg-slate-50 px-2 py-2">
              <input
                type="url"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://example.com or mailto:hello@vomp.in"
                className="admin-input flex-1 text-sm"
              />
              <button type="button" onClick={applyLink} className="admin-btn admin-btn-primary text-xs">
                Apply
              </button>
            </div>
          )}

          {panel === 'button' && (
            <div className="space-y-2 border-x border-slate-300 bg-slate-50 px-3 py-3">
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="text-xs text-slate-600">
                  Button text
                  <input
                    type="text"
                    value={button.text}
                    onChange={(e) => setButton((b) => ({ ...b, text: e.target.value }))}
                    className="admin-input mt-1 text-sm"
                  />
                </label>
                <label className="text-xs text-slate-600">
                  URL or &lt;placeholder&gt;
                  <input
                    type="text"
                    value={button.url}
                    onChange={(e) => setButton((b) => ({ ...b, url: e.target.value }))}
                    placeholder="https://… or <venue_list_url>"
                    className="admin-input mt-1 font-mono text-sm"
                  />
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="text-xs text-slate-600">
                  Alignment
                  <select
                    value={button.align}
                    onChange={(e) => setButton((b) => ({ ...b, align: e.target.value as BlockAlign }))}
                    className="admin-select ml-1 h-7 text-xs"
                  >
                    <option value="left">Left</option>
                    <option value="center">Center</option>
                    <option value="right">Right</option>
                  </select>
                </label>
                <label className="text-xs text-slate-600">
                  Style
                  <select
                    value={button.preset}
                    onChange={(e) => setButton((b) => ({ ...b, preset: e.target.value as ButtonPreset }))}
                    className="admin-select ml-1 h-7 text-xs"
                  >
                    {(Object.keys(BUTTON_PRESET_LABEL) as ButtonPreset[]).map((preset) => (
                      <option key={preset} value={preset}>
                        {BUTTON_PRESET_LABEL[preset]}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="button" onClick={applyButton} className="admin-btn admin-btn-primary text-xs">
                  Insert button
                </button>
              </div>
            </div>
          )}

          {panel === 'hero' && (
            <div className="space-y-2 border-x border-slate-300 bg-slate-50 px-3 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => heroFileInputRef.current?.click()}
                  disabled={heroUploading}
                  className="admin-btn admin-btn-ghost text-xs"
                >
                  {heroUploading ? 'Uploading…' : hero.imageUrl ? 'Replace image' : 'Upload image'}
                </button>
                {hero.imageUrl && (
                  <span className="truncate text-xs text-emerald-600">Image ready</span>
                )}
                <label className="ml-auto flex items-center gap-1 text-xs text-slate-600">
                  Fallback colour
                  <input
                    type="color"
                    value={hero.backgroundColor}
                    onChange={(e) => setHero((h) => ({ ...h, backgroundColor: e.target.value }))}
                    className="h-6 w-6 cursor-pointer rounded border border-slate-300 bg-white p-0"
                  />
                </label>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="text-xs text-slate-600">
                  Title
                  <input
                    type="text"
                    value={hero.title}
                    onChange={(e) => setHero((h) => ({ ...h, title: e.target.value }))}
                    className="admin-input mt-1 text-sm"
                  />
                </label>
                <label className="text-xs text-slate-600">
                  Subtitle
                  <input
                    type="text"
                    value={hero.subtitle}
                    onChange={(e) => setHero((h) => ({ ...h, subtitle: e.target.value }))}
                    className="admin-input mt-1 text-sm"
                  />
                </label>
                <label className="text-xs text-slate-600">
                  Button text
                  <input
                    type="text"
                    value={hero.buttonText}
                    onChange={(e) => setHero((h) => ({ ...h, buttonText: e.target.value }))}
                    className="admin-input mt-1 text-sm"
                  />
                </label>
                <label className="text-xs text-slate-600">
                  Button URL or &lt;placeholder&gt;
                  <input
                    type="text"
                    value={hero.buttonUrl}
                    onChange={(e) => setHero((h) => ({ ...h, buttonUrl: e.target.value }))}
                    placeholder="https://… or <venue_list_url>"
                    className="admin-input mt-1 font-mono text-sm"
                  />
                </label>
              </div>
              <div className="flex justify-end">
                <button type="button" onClick={applyHero} className="admin-btn admin-btn-primary text-xs">
                  Insert hero section
                </button>
              </div>
            </div>
          )}

          <EditorContent editor={editor} />
        </>
      )}

      {mode === 'html' && (
        <div>
          <p className="border-x border-slate-300 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Email HTML is sanitized on save. Scripts, iframes, forms, event handlers and unsafe URLs
            are removed; only email-safe tags and inline styles are kept. Switching back to Edit may
            simplify advanced markup such as tables.
          </p>
          <textarea
            value={value}
            onChange={(e) => onChange(e.target.value)}
            spellCheck={false}
            rows={16}
            className="block w-full resize-y rounded-b-lg border border-t-0 border-slate-300 bg-white px-4 py-3 font-mono text-xs text-slate-800 focus:outline-none"
          />
        </div>
      )}

      {mode === 'preview' && (
        <div className="rounded-b-lg border border-t-0 border-slate-300 bg-slate-100 p-4">
          <div className="mx-auto" style={{ maxWidth: previewWidth === 'mobile' ? '375px' : '640px' }}>
            <iframe
              title="Email preview"
              srcDoc={previewDoc}
              sandbox=""
              className="h-[460px] w-full rounded-lg border border-slate-300 bg-white"
            />
          </div>
          <p className="mt-2 text-center text-xs text-slate-500">
            Layout preview with placeholders shown literally. Use the template Preview action for the
            final sanitized output with sample values.
          </p>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept={IMAGE_ACCEPT}
        className="hidden"
        onChange={handleImageSelected}
      />
      <input
        ref={heroFileInputRef}
        type="file"
        accept={IMAGE_ACCEPT}
        className="hidden"
        onChange={handleHeroImageSelected}
      />
    </div>
  );
}

/** Wrap body HTML in an email-like document for the in-editor layout preview. */
function buildPreviewDocument(body: string): string {
  return `<!doctype html><html><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /><style>body{margin:0;background:#f3eef1;padding:16px;font-family:Arial,Helvetica,sans-serif;color:#1f2937;}.vomp-email{max-width:600px;margin:0 auto;background:#fff;padding:24px;border-radius:16px;}img{max-width:100%;height:auto;}</style></head><body><div class="vomp-email">${body}</div></body></html>`;
}

interface ModeTabProps {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}

function ModeTab({ active, onClick, children }: ModeTabProps): JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded px-3 py-1 text-xs font-semibold transition ${
        active ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:bg-slate-200'
      }`}
    >
      {children}
    </button>
  );
}

interface ToolbarButtonProps {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}

function ToolbarButton({ label, active, disabled, onClick, children }: ToolbarButtonProps): JSX.Element {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={`rounded px-2 py-1 text-xs font-semibold transition ${
        active ? 'bg-amber-100 text-amber-700' : 'text-slate-600 hover:bg-slate-200'
      } disabled:cursor-not-allowed disabled:opacity-40`}
    >
      {children}
    </button>
  );
}

function ToolbarDivider(): JSX.Element {
  return <span className="mx-1 h-5 w-px bg-slate-300" aria-hidden />;
}

// Re-exported for callers that need the editor type elsewhere.
export type { Editor as EmailEditorInstance };
