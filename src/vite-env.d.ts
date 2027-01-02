/// <reference types="vite/client" />

declare module '*.gs?raw' {
  const content: string;
  export default content;
}

interface BeforeInstallPromptEventGlobal extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface Window {
  __naiDeferredInstallPrompt?: BeforeInstallPromptEventGlobal | null;
}

