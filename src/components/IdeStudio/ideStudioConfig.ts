export type IdeSkinId = 'modern' | 'sublime' | 'codeblocks' | 'devcpp';

export type IdeLayoutMode = 'split-bottom' | 'sublime-3col' | 'focus-ide';

export type IdeWorkspaceViewMode = 'full-ide' | 'statement' | 'split';

export type IdeColorSchemeId =
  | 'auto'
  | 'monokai-st4'
  | 'mariana-st4'
  | 'codeblocks-classic'
  | 'devcpp-classic'
  | 'devcpp-obsidian'
  | 'vs-dark'
  | 'cozy-pastel'
  | 'light';

export type IdeSurfaceThemeKey =
  | 'auto'
  | 'monokai-st4'
  | 'mariana-st4'
  | 'codeblocks-classic'
  | 'devcpp-classic'
  | 'devcpp-obsidian'
  | 'vs-dark'
  | 'cozy-pastel'
  | 'light';

export interface IdeQuickActionsConfig {
  cpTemplate: boolean;
  freopen: boolean;
  stressTest: boolean;
  stressGuide: boolean;
  externalIde: boolean;
}

export interface IdeStudioSettings {
  skin: IdeSkinId;
  layout: IdeLayoutMode;
  defaultViewMode?: IdeWorkspaceViewMode;
  colorScheme: IdeColorSchemeId;
  showSidebar: boolean;
  showStatusBar: boolean;
  showConsoleRunnerFooter?: boolean;
  codeCompletion?: boolean;
  tabSize: 2 | 4;
  showQuickActions: IdeQuickActionsConfig;
}

export interface IdeSkinChromeTokens {
  toolbarBg: string;
  toolbarBorder: string;
  toolbarText: string;
  sidebarBg: string;
  sidebarText: string;
  sidebarActiveBg: string;
  sidebarActiveText: string;
  editorBg: string;
  statusBarBg: string;
  statusBarText: string;
  accent: string;
  accentSecondary: string;
  previewSwatches: readonly [string, string, string, string];
  isLightChrome: boolean;
}

export interface IdeSkinPreset {
  id: IdeSkinId;
  name: string;
  shortName: string;
  tagline: string;
  description: string;
  badge: string;
  defaultLayout: IdeLayoutMode;
  defaultColorScheme: IdeColorSchemeId;
  defaultShowSidebar: boolean;
  defaultShowStatusBar: boolean;
  shortcuts: {
    run: string;
    submit: string;
    label: string;
  };
  chrome: IdeSkinChromeTokens;
}

export interface IdeColorSchemeOption {
  id: IdeColorSchemeId;
  label: string;
  description: string;
  editorBg: string;
  swatches: readonly [string, string, string, string];
  isLight: boolean;
}

export interface IdeLayoutOption {
  id: IdeLayoutMode;
  label: string;
  shortLabel: string;
  description: string;
}

export const IDE_STUDIO_STORAGE_KEY = 'schooljudge_ide_studio_settings_v1';

export const DEFAULT_IDE_QUICK_ACTIONS: IdeQuickActionsConfig = {
  cpTemplate: true,
  freopen: true,
  stressTest: true,
  stressGuide: true,
  externalIde: true,
};

export const DEFAULT_IDE_STUDIO_SETTINGS: IdeStudioSettings = {
  skin: 'modern',
  layout: 'split-bottom',
  defaultViewMode: 'split',
  colorScheme: 'auto',
  showSidebar: false,
  showStatusBar: true,
  showConsoleRunnerFooter: true,
  codeCompletion: true,
  tabSize: 4,
  showQuickActions: { ...DEFAULT_IDE_QUICK_ACTIONS },
};

export const IDE_SKIN_PRESETS: ReadonlyArray<IdeSkinPreset> = [
  {
    id: 'modern',
    name: 'ChauCao Modern Studio',
    shortName: 'Modern',
    tagline: 'Mặc định đồng bộ giao diện App',
    description: 'Tự động đồng bộ màu Sáng / Tối / Pastel / Custom Theme của bạn, gọn gàng và tối ưu đọc đề.',
    badge: 'Mặc định',
    defaultLayout: 'split-bottom',
    defaultColorScheme: 'auto',
    defaultShowSidebar: false,
    defaultShowStatusBar: true,
    shortcuts: {
      run: 'Ctrl+Enter',
      submit: 'Ctrl+Shift+Enter',
      label: 'Ctrl+Enter Chạy · Ctrl+Shift+Enter Nộp',
    },
    chrome: {
      toolbarBg: 'var(--bg-surface-elevated)',
      toolbarBorder: 'var(--border-subtle)',
      toolbarText: 'var(--text-main)',
      sidebarBg: 'var(--bg-surface)',
      sidebarText: 'var(--text-secondary)',
      sidebarActiveBg: 'var(--primary-subtle)',
      sidebarActiveText: 'var(--primary)',
      editorBg: 'var(--bg-code, var(--bg-app))',
      statusBarBg: 'var(--bg-surface-elevated)',
      statusBarText: 'var(--text-secondary)',
      accent: 'var(--primary)',
      accentSecondary: 'var(--accent-cyan)',
      previewSwatches: ['#6366F1', '#06B6D4', '#10B981', '#F59E0B'],
      isLightChrome: false,
    },
  },
  {
    id: 'sublime',
    name: 'Sublime Text CP Pro',
    shortName: 'Sublime CP',
    tagline: 'Bố cục 3-Cột Code / Input / Output chuẩn thi đấu',
    description: 'Tái hiện chân thực Sublime Text 4 (Monokai / Mariana + Sidebar cây file + bố cục 3 cột CP siêu tốc).',
    badge: 'Thi đấu HSG/OI',
    defaultLayout: 'sublime-3col',
    defaultColorScheme: 'monokai-st4',
    defaultShowSidebar: true,
    defaultShowStatusBar: true,
    shortcuts: {
      run: 'Ctrl+B',
      submit: 'Ctrl+Shift+B',
      label: 'Ctrl+B Chạy · Ctrl+Shift+B Nộp',
    },
    chrome: {
      toolbarBg: '#2E3238',
      toolbarBorder: '#1E2227',
      toolbarText: '#F8F8F2',
      sidebarBg: '#22262B',
      sidebarText: '#C5C8C6',
      sidebarActiveBg: '#343A40',
      sidebarActiveText: '#66D9EF',
      editorBg: '#272822',
      statusBarBg: '#2E3238',
      statusBarText: '#D8DEE9',
      accent: '#F92672',
      accentSecondary: '#A6E22E',
      previewSwatches: ['#F92672', '#66D9EF', '#A6E22E', '#E6DB74'],
      isLightChrome: false,
    },
  },
  {
    id: 'codeblocks',
    name: 'Code::Blocks Classic',
    shortName: 'Code::Blocks',
    tagline: 'Thanh công cụ cổ điển & nền trắng sắc nét',
    description: 'Phong cách phòng máy trường học quen thuộc: toolbar xám sáng, Management tree & syntax xanh đậm rõ nét.',
    badge: 'Phòng máy THCS/THPT',
    defaultLayout: 'split-bottom',
    defaultColorScheme: 'codeblocks-classic',
    defaultShowSidebar: true,
    defaultShowStatusBar: true,
    shortcuts: {
      run: 'F9',
      submit: 'Ctrl+Shift+Enter',
      label: 'Ctrl+F9 Build · Ctrl+F10 Run · F9 Build & Run',
    },
    chrome: {
      toolbarBg: '#ECEEF2',
      toolbarBorder: '#CBD2DC',
      toolbarText: '#1F2937',
      sidebarBg: '#F5F6F8',
      sidebarText: '#334155',
      sidebarActiveBg: '#DCE8FA',
      sidebarActiveText: '#0000A0',
      editorBg: '#FFFFFF',
      statusBarBg: '#E5E8EE',
      statusBarText: '#334155',
      accent: '#0000A0',
      accentSecondary: '#00A000',
      previewSwatches: ['#0000A0', '#00A000', '#0000FF', '#FF0000'],
      isLightChrome: true,
    },
  },
  {
    id: 'devcpp',
    name: 'Dev-C++ Classic',
    shortName: 'Dev-C++',
    tagline: 'Biên dịch & Chạy quen thuộc chuẩn HSG',
    description: 'Toolbar xanh-xám sáng đặc trưng của Embarcadero Dev-C++, hỗ trợ cả bảng màu Classic lẫn Obsidian.',
    badge: 'Kinh điển',
    defaultLayout: 'split-bottom',
    defaultColorScheme: 'devcpp-classic',
    defaultShowSidebar: true,
    defaultShowStatusBar: true,
    shortcuts: {
      run: 'F11',
      submit: 'Ctrl+Shift+Enter',
      label: 'F11 Biên dịch & Chạy · Ctrl+Shift+Enter Nộp',
    },
    chrome: {
      toolbarBg: '#F0F3F8',
      toolbarBorder: '#C7D3E3',
      toolbarText: '#1E293B',
      sidebarBg: '#F7F9FC',
      sidebarText: '#334155',
      sidebarActiveBg: '#DBEAFE',
      sidebarActiveText: '#1D4ED8',
      editorBg: '#FFFFFF',
      statusBarBg: '#E6ECF5',
      statusBarText: '#334155',
      accent: '#1D4ED8',
      accentSecondary: '#059669',
      previewSwatches: ['#000080', '#0078D7', '#A31515', '#008000'],
      isLightChrome: true,
    },
  },
];

export const IDE_SKIN_PRESET_MAP: Record<IdeSkinId, IdeSkinPreset> = IDE_SKIN_PRESETS.reduce(
  (acc, preset) => {
    acc[preset.id] = preset;
    return acc;
  },
  {} as Record<IdeSkinId, IdeSkinPreset>
);

export const IDE_COLOR_SCHEME_OPTIONS: ReadonlyArray<IdeColorSchemeOption> = [
  {
    id: 'auto',
    label: 'Theo giao diện App',
    description: 'Tự đổi theo Sáng / Tối / Pastel / Custom Theme',
    editorBg: '#111827',
    swatches: ['#6366F1', '#38BDF8', '#34D399', '#FBBF24'],
    isLight: false,
  },
  {
    id: 'monokai-st4',
    label: 'Monokai (Sublime Text 4)',
    description: 'Nền #272822 chuẩn ST4 với hồng-lam-lục-vàng kinh điển',
    editorBg: '#272822',
    swatches: ['#F92672', '#66D9EF', '#A6E22E', '#E6DB74'],
    isLight: false,
  },
  {
    id: 'mariana-st4',
    label: 'Mariana (Sublime Text 4)',
    description: 'Nền xanh-xám #303841 dịu mắt mặc định Sublime Text 4',
    editorBg: '#303841',
    swatches: ['#C695C6', '#6699CC', '#99C794', '#F9AE58'],
    isLight: false,
  },
  {
    id: 'codeblocks-classic',
    label: 'Code::Blocks Classic',
    description: 'Chuẩn lexer_cpp.xml: từ khóa #0000A0, STL #00A000, comment #9898D9, toán tử #FF0000',
    editorBg: '#FFFFFF',
    swatches: ['#0000A0', '#00A000', '#0000FF', '#FF0000'],
    isLight: true,
  },
  {
    id: 'devcpp-classic',
    label: 'Dev-C++ Classic',
    description: 'Nền trắng sắc nét, từ khóa navy đậm & chuỗi đỏ thẫm',
    editorBg: '#FFFFFF',
    swatches: ['#000080', '#0078D7', '#A31515', '#008000'],
    isLight: true,
  },
  {
    id: 'devcpp-obsidian',
    label: 'Dev-C++ Obsidian',
    description: 'Bản tối hiện đại #1E222A dành cho lập trình ban đêm',
    editorBg: '#1E222A',
    swatches: ['#60A5FA', '#34D399', '#FBBF24', '#F472B6'],
    isLight: false,
  },
  {
    id: 'vs-dark',
    label: 'VS Code Dark+',
    description: 'Bảng màu tối tiêu chuẩn của Visual Studio Code',
    editorBg: '#1E1E1E',
    swatches: ['#569CD6', '#4EC9B0', '#CE9178', '#DCDCAA'],
    isLight: false,
  },
  {
    id: 'cozy-pastel',
    label: 'Cozy Pastel Cream',
    description: 'Nền kem ấm #FFFDF7 êm mắt kiểu ghi chú học tập',
    editorBg: '#FFFDF7',
    swatches: ['#7250A3', '#1F6E50', '#A5304D', '#8A5A0C'],
    isLight: true,
  },
  {
    id: 'light',
    label: 'VS Code Light',
    description: 'Nền sáng rõ ràng chuẩn phòng thi',
    editorBg: '#FFFFFF',
    swatches: ['#0000FF', '#267F99', '#A31515', '#008000'],
    isLight: true,
  },
];

export const IDE_LAYOUT_OPTIONS: ReadonlyArray<IdeLayoutOption> = [
  {
    id: 'split-bottom',
    label: 'Console dưới (Chuẩn Desktop IDE)',
    shortLabel: 'Console dưới',
    description: 'Code C++ rộng toàn chiều ngang bên trên; Console Input / Output / Build Messages & Sinh Test nằm gọn bên dưới.',
  },
  {
    id: 'sublime-3col',
    label: 'Sublime 3-Cột (Code | Input/Output)',
    shortLabel: 'Sublime 3-Cột',
    description: 'Cột Code rộng bên trái, cột Input trên & Output dưới song song bên phải — nhìn test & chạy cực nhanh!',
  },
  {
    id: 'focus-ide',
    label: 'Tối đa vùng Code (Focus IDE)',
    shortLabel: 'Tối đa Code',
    description: 'Thu gọn tối đa thanh phụ để dành gần như toàn bộ không gian cho vùng soạn thảo Code C++ trong chế độ Full-Viewport IDE.',
  },
];

const VALID_SKINS = new Set<IdeSkinId>(['modern', 'sublime', 'codeblocks', 'devcpp']);
const VALID_LAYOUTS = new Set<IdeLayoutMode>(['split-bottom', 'sublime-3col', 'focus-ide']);
const VALID_VIEW_MODES = new Set<IdeWorkspaceViewMode>(['full-ide', 'statement', 'split']);
const VALID_COLOR_SCHEMES = new Set<IdeColorSchemeId>([
  'auto',
  'monokai-st4',
  'mariana-st4',
  'codeblocks-classic',
  'devcpp-classic',
  'devcpp-obsidian',
  'vs-dark',
  'cozy-pastel',
  'light',
]);

export function formatContestFolderName(title?: string, problemCode?: string): string {
  const stripVietnamese = (input: string): string =>
    input
      .replace(/[đĐ]/g, 'D')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');

  const slug = stripVietnamese((title || '').trim());
  if (slug) {
    const truncated = slug.slice(0, 28).replace(/_+$/g, '');
    if (truncated) return truncated;
  }

  const codeSlug = stripVietnamese((problemCode || '').trim());
  if (codeSlug) {
    return `${codeSlug.slice(0, 18)}_WORKSPACE`;
  }
  return 'CPP_WORKSPACE';
}

export function sanitizeIdeStudioSettings(raw: unknown): IdeStudioSettings {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_IDE_STUDIO_SETTINGS,
      showQuickActions: { ...DEFAULT_IDE_QUICK_ACTIONS },
    };
  }
  const obj = raw as Record<string, unknown>;
  const skin: IdeSkinId =
    typeof obj.skin === 'string' && VALID_SKINS.has(obj.skin as IdeSkinId)
      ? (obj.skin as IdeSkinId)
      : DEFAULT_IDE_STUDIO_SETTINGS.skin;
  const layout: IdeLayoutMode =
    typeof obj.layout === 'string' && VALID_LAYOUTS.has(obj.layout as IdeLayoutMode)
      ? (obj.layout as IdeLayoutMode)
      : DEFAULT_IDE_STUDIO_SETTINGS.layout;
  const defaultViewMode: IdeWorkspaceViewMode =
    typeof obj.defaultViewMode === 'string' && VALID_VIEW_MODES.has(obj.defaultViewMode as IdeWorkspaceViewMode)
      ? (obj.defaultViewMode as IdeWorkspaceViewMode)
      : DEFAULT_IDE_STUDIO_SETTINGS.defaultViewMode || 'split';
  const colorScheme: IdeColorSchemeId =
    typeof obj.colorScheme === 'string' && VALID_COLOR_SCHEMES.has(obj.colorScheme as IdeColorSchemeId)
      ? (obj.colorScheme as IdeColorSchemeId)
      : DEFAULT_IDE_STUDIO_SETTINGS.colorScheme;
  const tabSize: 2 | 4 = obj.tabSize === 2 ? 2 : 4;
  const rawQa = (obj.showQuickActions && typeof obj.showQuickActions === 'object'
    ? obj.showQuickActions
    : {}) as Record<string, unknown>;

  return {
    skin,
    layout,
    defaultViewMode,
    colorScheme,
    showSidebar: typeof obj.showSidebar === 'boolean' ? obj.showSidebar : DEFAULT_IDE_STUDIO_SETTINGS.showSidebar,
    showStatusBar:
      typeof obj.showStatusBar === 'boolean' ? obj.showStatusBar : DEFAULT_IDE_STUDIO_SETTINGS.showStatusBar,
    showConsoleRunnerFooter:
      typeof obj.showConsoleRunnerFooter === 'boolean' ? obj.showConsoleRunnerFooter : true,
    codeCompletion:
      typeof obj.codeCompletion === 'boolean' ? obj.codeCompletion : true,
    tabSize,
    showQuickActions: {
      cpTemplate: typeof rawQa.cpTemplate === 'boolean' ? rawQa.cpTemplate : DEFAULT_IDE_QUICK_ACTIONS.cpTemplate,
      freopen: typeof rawQa.freopen === 'boolean' ? rawQa.freopen : DEFAULT_IDE_QUICK_ACTIONS.freopen,
      stressTest: typeof rawQa.stressTest === 'boolean' ? rawQa.stressTest : DEFAULT_IDE_QUICK_ACTIONS.stressTest,
      stressGuide: typeof rawQa.stressGuide === 'boolean' ? rawQa.stressGuide : DEFAULT_IDE_QUICK_ACTIONS.stressGuide,
      externalIde: typeof rawQa.externalIde === 'boolean' ? rawQa.externalIde : DEFAULT_IDE_QUICK_ACTIONS.externalIde,
    },
  };
}

export function loadIdeStudioSettings(): IdeStudioSettings {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return sanitizeIdeStudioSettings(null);
    }
    const raw = window.localStorage.getItem(IDE_STUDIO_STORAGE_KEY);
    if (!raw) return sanitizeIdeStudioSettings(null);
    return sanitizeIdeStudioSettings(JSON.parse(raw));
  } catch {
    return sanitizeIdeStudioSettings(null);
  }
}

export function saveIdeStudioSettings(settings: IdeStudioSettings): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(IDE_STUDIO_STORAGE_KEY, JSON.stringify(sanitizeIdeStudioSettings(settings)));
  } catch {
    // Ignore restricted storage errors
  }
}

export function applySkinPreset(current: IdeStudioSettings, skinId: IdeSkinId): IdeStudioSettings {
  const preset = IDE_SKIN_PRESET_MAP[skinId] || IDE_SKIN_PRESET_MAP.modern;
  return {
    ...current,
    skin: preset.id,
    layout: preset.defaultLayout,
    colorScheme: preset.defaultColorScheme,
    showSidebar: preset.defaultShowSidebar,
    showStatusBar: preset.defaultShowStatusBar,
    showQuickActions: { ...current.showQuickActions },
  };
}

interface MonacoLikeNamespace {
  editor?: {
    defineTheme?: (
      themeName: string,
      themeData: {
        base: 'vs' | 'vs-dark' | 'hc-black';
        inherit: boolean;
        rules: Array<{ token: string; foreground?: string; fontStyle?: string }>;
        colors: Record<string, string>;
      }
    ) => void;
  };
}

const registeredMonacoInstances = new WeakSet<object>();

export function registerIdeMonacoThemes(monacoNs: unknown): boolean {
  try {
    const ns = monacoNs as MonacoLikeNamespace | null | undefined;
    if (!ns || !ns.editor || typeof ns.editor.defineTheme !== 'function') {
      return false;
    }
    if (registeredMonacoInstances.has(ns as object)) {
      return true;
    }

    // 1. Authentic Sublime Text 4 Monokai (Monokai.sublime-color-scheme)
    ns.editor.defineTheme('monokai-st4', {
      base: 'vs-dark',
      inherit: true,
      rules: [
        { token: '', foreground: 'F8F8F2' },
        { token: 'comment', foreground: '75715E', fontStyle: 'italic' },
        { token: 'keyword', foreground: 'F92672' },
        { token: 'keyword.control', foreground: 'F92672' },
        { token: 'operator', foreground: 'F92672' },
        { token: 'type', foreground: '66D9EF', fontStyle: 'italic' },
        { token: 'type.identifier', foreground: '66D9EF' },
        { token: 'identifier', foreground: 'F8F8F2' },
        { token: 'function', foreground: 'A6E22E' },
        { token: 'string', foreground: 'E6DB74' },
        { token: 'string.escape', foreground: 'AE81FF' },
        { token: 'number', foreground: 'AE81FF' },
        { token: 'constant', foreground: 'AE81FF' },
        { token: 'preproc', foreground: 'F92672' },
        { token: 'meta.preprocessor', foreground: 'FD971F' },
        { token: 'delimiter', foreground: 'F8F8F2' },
      ],
      colors: {
        'editor.background': '#272822',
        'editor.foreground': '#F8F8F2',
        'editorCursor.foreground': '#F8F8F0',
        'editor.lineHighlightBackground': '#3E3D32',
        'editor.selectionBackground': '#49483E',
        'editor.inactiveSelectionBackground': '#3B3A32',
        'editorLineNumber.foreground': '#90908A',
        'editorLineNumber.activeForeground': '#F8F8F2',
        'editorGutter.background': '#272822',
        'editorIndentGuide.background1': '#3B3A32',
        'editorIndentGuide.activeBackground1': '#75715E',
        'editorBracketMatch.background': '#49483E',
        'editorBracketMatch.border': '#A6E22E',
      },
    });

    // 2. Authentic Sublime Text 4 Mariana (Mariana.sublime-color-scheme)
    ns.editor.defineTheme('mariana-st4', {
      base: 'vs-dark',
      inherit: true,
      rules: [
        { token: '', foreground: 'D8DEE9' },
        { token: 'comment', foreground: 'A6ACB9', fontStyle: 'italic' },
        { token: 'keyword', foreground: 'C695C6' },
        { token: 'operator', foreground: 'EC5F66' },
        { token: 'type', foreground: '5FB4B4' },
        { token: 'type.identifier', foreground: '5FB4B4' },
        { token: 'function', foreground: '6699CC' },
        { token: 'string', foreground: '99C794' },
        { token: 'number', foreground: 'F9AE58' },
        { token: 'constant', foreground: 'F9AE58' },
        { token: 'preproc', foreground: 'EC5F66' },
        { token: 'delimiter', foreground: 'C0C5CE' },
      ],
      colors: {
        'editor.background': '#303841',
        'editor.foreground': '#D8DEE9',
        'editorCursor.foreground': '#F9AE58',
        'editor.lineHighlightBackground': '#3B444F',
        'editor.selectionBackground': '#4E5A65',
        'editor.inactiveSelectionBackground': '#3F4954',
        'editorLineNumber.foreground': '#7A8694',
        'editorLineNumber.activeForeground': '#F9AE58',
        'editorGutter.background': '#2B323A',
        'editorIndentGuide.background1': '#3F4954',
        'editorIndentGuide.activeBackground1': '#6699CC',
      },
    });

    // 3. Code::Blocks Classic — 100% Authentic REA lexer_cpp.xml RGB Palette
    ns.editor.defineTheme('codeblocks-classic', {
      base: 'vs',
      inherit: true,
      rules: [
        { token: '', foreground: '000000' },
        { token: 'comment', foreground: '9898D9' },
        { token: 'comment.doc', foreground: '8080FF', fontStyle: 'bold' },
        { token: 'number', foreground: 'F000F0' },
        { token: 'keyword', foreground: '0000A0', fontStyle: 'bold' },
        { token: 'keyword.control', foreground: '0000A0', fontStyle: 'bold' },
        { token: 'type', foreground: '00A000', fontStyle: 'bold' },
        { token: 'type.identifier', foreground: '00A000', fontStyle: 'bold' },
        { token: 'class', foreground: 'BE00BE', fontStyle: 'bold' },
        { token: 'type.class', foreground: 'BE00BE', fontStyle: 'bold' },
        { token: 'string', foreground: '0000FF' },
        { token: 'string.char', foreground: 'E0A000' },
        { token: 'character', foreground: 'E0A000' },
        { token: 'meta.preprocessor', foreground: '00A000' },
        { token: 'keyword.directive', foreground: '00A000' },
        { token: 'preproc', foreground: '00A000' },
        { token: 'operator', foreground: 'FF0000' },
        { token: 'delimiter', foreground: 'FF0000' },
      ],
      colors: {
        'editor.background': '#FFFFFF',
        'editor.foreground': '#000000',
        'editorCursor.foreground': '#000000',
        'editor.lineHighlightBackground': '#E8F2FE',
        'editor.selectionBackground': '#B4D7FF',
        'editorLineNumber.foreground': '#64748B',
        'editorLineNumber.activeForeground': '#0000A0',
        'editorGutter.background': '#F0F0F0',
        'editorIndentGuide.background1': '#E2E8F0',
      },
    });

    // 4. Dev-C++ Classic (crisp light theme with navy bold keywords & crimson strings)
    ns.editor.defineTheme('devcpp-classic', {
      base: 'vs',
      inherit: true,
      rules: [
        { token: '', foreground: '111827' },
        { token: 'comment', foreground: '0078D7', fontStyle: 'italic' },
        { token: 'keyword', foreground: '000080', fontStyle: 'bold' },
        { token: 'type', foreground: '000080', fontStyle: 'bold' },
        { token: 'string', foreground: 'A31515' },
        { token: 'number', foreground: '800080' },
        { token: 'preproc', foreground: '008000', fontStyle: 'bold' },
        { token: 'operator', foreground: '1E293B' },
        { token: 'delimiter', foreground: '334155' },
      ],
      colors: {
        'editor.background': '#FFFFFF',
        'editor.foreground': '#111827',
        'editorCursor.foreground': '#1D4ED8',
        'editor.lineHighlightBackground': '#EEF4FC',
        'editor.selectionBackground': '#BBD7FA',
        'editorLineNumber.foreground': '#64748B',
        'editorLineNumber.activeForeground': '#1D4ED8',
        'editorGutter.background': '#F0F3F8',
        'editorIndentGuide.background1': '#E2E8F0',
      },
    });

    // 5. Dev-C++ Obsidian (modern dark slate edition #1E222A)
    ns.editor.defineTheme('devcpp-obsidian', {
      base: 'vs-dark',
      inherit: true,
      rules: [
        { token: '', foreground: 'E2E8F0' },
        { token: 'comment', foreground: '64748B', fontStyle: 'italic' },
        { token: 'keyword', foreground: '60A5FA', fontStyle: 'bold' },
        { token: 'type', foreground: '34D399', fontStyle: 'bold' },
        { token: 'string', foreground: 'FBBF24' },
        { token: 'number', foreground: 'F472B6' },
        { token: 'preproc', foreground: 'A78BFA', fontStyle: 'bold' },
        { token: 'operator', foreground: 'CBD5E1' },
        { token: 'delimiter', foreground: '94A3B8' },
      ],
      colors: {
        'editor.background': '#1E222A',
        'editor.foreground': '#E2E8F0',
        'editorCursor.foreground': '#60A5FA',
        'editor.lineHighlightBackground': '#262B36',
        'editor.selectionBackground': '#334155',
        'editorLineNumber.foreground': '#64748B',
        'editorLineNumber.activeForeground': '#60A5FA',
        'editorGutter.background': '#171A21',
        'editorIndentGuide.background1': '#2C3240',
      },
    });

    // 6. Cozy Pastel Cream (ensured registered when selected explicitly or via auto)
    ns.editor.defineTheme('cozy-pastel', {
      base: 'vs',
      inherit: true,
      rules: [
        { token: 'comment', foreground: '8C7E71', fontStyle: 'italic' },
        { token: 'keyword', foreground: '7250A3', fontStyle: 'bold' },
        { token: 'type', foreground: '1F6E50', fontStyle: 'bold' },
        { token: 'string', foreground: 'A5304D' },
        { token: 'number', foreground: '8A5A0C' },
        { token: 'delimiter', foreground: '5A5149' },
      ],
      colors: {
        'editor.background': '#FFFDF7',
        'editor.foreground': '#38322C',
        'editorLineNumber.foreground': '#9A8D80',
        'editorLineNumber.activeForeground': '#7250A3',
        'editor.lineHighlightBackground': '#FFF4D4',
        'editor.selectionBackground': '#E6D6F8',
        'editorCursor.foreground': '#7250A3',
        'editorIndentGuide.background1': '#EFE6D8',
        'editorGutter.background': '#FAF4E8',
      },
    });

    registeredMonacoInstances.add(ns as object);
    return true;
  } catch {
    return false;
  }
}

export function getIdeSurfaceThemeKey(
  skin: IdeSkinId,
  colorScheme: IdeColorSchemeId
): IdeSurfaceThemeKey {
  if (colorScheme !== 'auto') {
    return colorScheme;
  }
  if (skin === 'modern') {
    return 'auto';
  }
  const preset = IDE_SKIN_PRESET_MAP[skin];
  return preset ? preset.defaultColorScheme : 'auto';
}

export function resolveIdeMonacoTheme(
  colorScheme: IdeColorSchemeId,
  appTheme?: string | null,
  customBase?: string | null,
  monacoNs?: unknown
): string {
  const registered = monacoNs ? registerIdeMonacoThemes(monacoNs) : false;

  if (colorScheme === 'auto') {
    const effective =
      appTheme === 'custom'
        ? customBase ||
          (typeof document !== 'undefined' ? document.documentElement.getAttribute('data-custom-base') : null) ||
          'dark'
        : appTheme;
    if (effective === 'cozy') {
      return registered || !monacoNs ? 'cozy-pastel' : 'light';
    }
    if (effective === 'light') return 'light';
    return 'vs-dark';
  }

  if (colorScheme === 'vs-dark' || colorScheme === 'light') {
    return colorScheme;
  }

  if (monacoNs && !registered) {
    if (colorScheme === 'codeblocks-classic' || colorScheme === 'devcpp-classic' || colorScheme === 'cozy-pastel') {
      return 'light';
    }
    return 'vs-dark';
  }

  return colorScheme;
}

export function getIdeCompletionMonacoOptions(enabled: boolean) {
  return {
    quickSuggestions: enabled ? { other: true, comments: false, strings: true } : false,
    suggestOnTriggerCharacters: enabled,
    acceptSuggestionOnCommitCharacter: false,
    wordBasedSuggestions: (enabled ? 'allDocuments' : 'off') as 'allDocuments' | 'off',
    tabCompletion: (enabled ? 'on' : 'off') as 'on' | 'off',
    snippetSuggestions: (enabled ? 'top' : 'none') as 'top' | 'none',
    acceptSuggestionOnEnter: (enabled ? 'smart' : 'off') as 'smart' | 'off',
    parameterHints: { enabled },
    inlineSuggest: { enabled },
  };
}
