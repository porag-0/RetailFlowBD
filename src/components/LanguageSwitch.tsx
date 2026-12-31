import { Lang, useI18n } from '../lib/i18n';

interface Props {
  onSelect?: (lang: Lang) => void;
}

export function LanguageSwitch({ onSelect }: Props) {
  const { lang, setLang } = useI18n();

  const handlePick = (next: Lang) => {
    setLang(next);
    onSelect?.(next);
  };

  return (
    <div
      role="group"
      aria-label="Language switch"
      className="inline-flex items-center p-0.5 rounded-xl bg-slate-100/90 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 shrink-0"
    >
      <button
        type="button"
        onClick={() => handlePick('en')}
        className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap active:scale-95 ${
          lang === 'en'
            ? 'bg-gradient-to-r from-[#FF6B1A] to-[#F59E0B] text-white shadow-sm shadow-orange-500/25'
            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => handlePick('bn')}
        className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap active:scale-95 ${
          lang === 'bn'
            ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-sm shadow-emerald-500/25'
            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
        }`}
      >
        বাংলা
      </button>
    </div>
  );
}
