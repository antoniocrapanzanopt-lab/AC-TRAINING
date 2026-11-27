import React, { useState, useRef, useMemo } from 'react';
import {
  Palette,
  Type,
  Sparkles,
  Save,
  RotateCcw,
  Instagram,
  Upload,
  Image as ImageIcon,
  Trash2,
  CheckCircle2,
  Eye,
} from 'lucide-react';
import { loadBrandKit, saveBrandKit, DEFAULT_BRAND_KIT } from '../../services/brandKitService';
import { BrandKit, TitleFontFamily, BodyFontFamily, LogoPosition } from '../../types/carousel';
import { useToast } from '../../context/ToastContext';

export const StudioBrandKitPage: React.FC = () => {
  const { showSuccess, showError } = useToast();
  const [brandKit, setBrandKit] = useState<BrandKit>(() => loadBrandKit());
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() => JSON.stringify(loadBrandKit()));
  const fileInputRef = useRef<HTMLInputElement>(null);

  const hasUnsavedChanges = useMemo(
    () => JSON.stringify(brandKit) !== savedSnapshot,
    [brandKit, savedSnapshot]
  );

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      showError("L'immagine del logo supera i 5MB. Seleziona un file più leggero.");
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      if (event.target?.result) {
        const dataUrl = event.target.result as string;
        setBrandKit((prev) => ({
          ...prev,
          logoUrl: dataUrl,
        }));
        showSuccess('Logo caricato! Clicca su "Salva Brand Kit" per confermare.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleUseDefaultLogo = () => {
    setBrandKit((prev) => ({
      ...prev,
      logoUrl: '/ac-logo-transparent.png',
    }));
    showSuccess('Logo AC applicato! Clicca su "Salva Brand Kit" per confermare.');
  };

  const handleRemoveLogo = () => {
    setBrandKit((prev) => ({
      ...prev,
      logoUrl: null,
    }));
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    showSuccess('Logo rimosso.');
  };

  const handleSave = () => {
    try {
      saveBrandKit(brandKit);
      setSavedSnapshot(JSON.stringify(brandKit));
      showSuccess('Brand Kit salvato e sincronizzato sulle grafiche!');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Errore nel salvataggio';
      showError(message);
    }
  };

  const handleResetDefaults = () => {
    const defaults = { ...DEFAULT_BRAND_KIT };
    setBrandKit(defaults);
    saveBrandKit(defaults);
    setSavedSnapshot(JSON.stringify(defaults));
    showSuccess('Brand Kit ripristinato ai valori predefiniti.');
  };

  return (
    <div className="space-y-6 max-w-[1400px] mx-auto pb-12">
      {/* HEADER BRAND KIT */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800/80 pb-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight flex items-center gap-2 font-sans">
              <Palette className="w-6 h-6 text-amber-400" />
              Brand Kit
            </h1>
            {hasUnsavedChanges && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500/15 text-amber-300 border border-amber-500/35 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                Modifiche non salvate
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Configura logo, dati profilo, colori e font applicati automaticamente a copertine, caroselli e stories.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-900 border border-slate-700 text-slate-300 hover:text-white hover:border-slate-600 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
            <span>Ripristina Default</span>
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={!hasUnsavedChanges}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 shadow-md shadow-amber-500/20 transition-all active:scale-[0.98] cursor-pointer disabled:cursor-default"
          >
            <Save className="w-4 h-4" />
            <span>Salva Brand Kit</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* COLONNA SINISTRA: IDENTITÀ PROFILO, LOGO & WATERMARK */}
        <div className="p-5 sm:p-6 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-5 shadow-md">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Instagram className="w-4 h-4 text-rose-400" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-white font-mono">
                Identità Profilo & Watermark
              </h2>
            </div>
            <span className="text-[11px] font-mono text-slate-500">Logo & Firma</span>
          </div>

          {/* BOX CARICAMENTO E ANTEPRIMA LOGO */}
          <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-amber-400" />
                <span className="text-xs font-bold text-white uppercase tracking-wider font-mono">
                  Logo Ufficiale
                </span>
              </div>
              {brandKit.logoUrl ? (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> Attivo
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-slate-800 text-slate-400 border border-slate-700">
                  Nessun logo
                </span>
              )}
            </div>

            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
              <div className="w-20 h-20 rounded-xl bg-slate-900 border border-slate-700/80 p-2 flex items-center justify-center shrink-0 overflow-hidden">
                {brandKit.logoUrl ? (
                  <img
                    src={brandKit.logoUrl}
                    alt="Logo Brand"
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center text-slate-600 gap-1 text-center">
                    <ImageIcon className="w-6 h-6" />
                    <span className="text-[9px] font-mono">NO LOGO</span>
                  </div>
                )}
              </div>

              <div className="flex-1 space-y-2 w-full">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={handleLogoUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 border border-purple-500/40 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer active:scale-95"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{brandKit.logoUrl ? 'Sostituisci Logo' : 'Carica Logo (PNG/JPG)'}</span>
                  </button>

                  {!brandKit.logoUrl && (
                    <button
                      type="button"
                      onClick={handleUseDefaultLogo}
                      className="px-2.5 py-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                      title="Applica il logo AC Coaching trasparente predefinito"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                      <span>Usa Logo AC</span>
                    </button>
                  )}

                  {brandKit.logoUrl && (
                    <button
                      type="button"
                      onClick={handleRemoveLogo}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 border border-slate-700 hover:border-rose-500/40 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Rimuovi</span>
                    </button>
                  )}
                </div>

                <p className="text-[11px] text-slate-400">
                  Consigliato PNG trasparente o SVG (max 5MB). Applicato automaticamente alle grafiche.
                </p>
              </div>
            </div>

            <div className="pt-2.5 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label className="text-[11px] font-bold text-slate-400">
                Posizione Logo nelle Grafiche:
              </label>
              <select
                value={brandKit.logoPosition || 'top_left'}
                onChange={(e) =>
                  setBrandKit({ ...brandKit, logoPosition: e.target.value as LogoPosition })
                }
                className="px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-xs font-bold text-amber-300 focus:outline-none focus:border-amber-500 cursor-pointer"
              >
                <option value="top_left">In alto a sinistra (Consigliato)</option>
                <option value="top_right">In alto a destra</option>
                <option value="bottom_left">In basso a sinistra</option>
                <option value="none">Disattivato (Non mostrare logo)</option>
              </select>
            </div>
          </div>

          {/* DATI TESTUALI BRAND */}
          <div className="space-y-3.5">
            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1">
                Nome Brand / Insegna
              </label>
              <input
                type="text"
                value={brandKit.brandName}
                onChange={(e) => setBrandKit({ ...brandKit, brandName: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 focus:border-amber-400 focus:outline-none text-white text-xs font-bold"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1">
                Handle Instagram Autore
              </label>
              <input
                type="text"
                value={brandKit.authorHandle}
                onChange={(e) => setBrandKit({ ...brandKit, authorHandle: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 focus:border-amber-400 focus:outline-none text-white text-xs font-mono"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1">
                Firma / Qualifica Professionale
              </label>
              <input
                type="text"
                value={brandKit.authorSignature}
                onChange={(e) => setBrandKit({ ...brandKit, authorSignature: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 focus:border-amber-400 focus:outline-none text-white text-xs"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1">
                Testo Watermark Slide & Cover
              </label>
              <input
                type="text"
                value={brandKit.watermarkText}
                onChange={(e) => setBrandKit({ ...brandKit, watermarkText: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 focus:border-amber-400 focus:outline-none text-white text-xs font-mono"
              />
            </div>
          </div>
        </div>

        {/* COLONNA DESTRA: PALETTE, TIPOGRAFIA & ANTEPRIMA LIVE */}
        <div className="space-y-6">
          {/* SEZIONE 2: PALETTE COLORI (SOLO I 3 COLORI REALI PERSISTITI) */}
          <div className="p-5 sm:p-6 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-4 shadow-md">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Palette className="w-4 h-4 text-amber-400" />
                <h2 className="text-xs font-bold uppercase tracking-wider text-white font-mono">
                  Palette Colori
                </h2>
              </div>
              <span className="text-[11px] font-mono text-amber-300/90 font-semibold">HEX</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {/* COLORE ACCENTO */}
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white">Accento</span>
                  <div
                    className="w-4 h-4 rounded-full border border-white/20 shrink-0"
                    style={{ backgroundColor: brandKit.accentColor }}
                  />
                </div>
                <input
                  type="color"
                  value={brandKit.accentColor}
                  onChange={(e) =>
                    setBrandKit({
                      ...brandKit,
                      accentColor: e.target.value,
                      ctaColor: e.target.value,
                    })
                  }
                  className="w-full h-9 rounded-lg cursor-pointer bg-transparent border-0"
                />
                <input
                  type="text"
                  value={brandKit.accentColor.toUpperCase()}
                  onChange={(e) =>
                    setBrandKit({
                      ...brandKit,
                      accentColor: e.target.value,
                      ctaColor: e.target.value,
                    })
                  }
                  className="w-full px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[11px] font-mono text-slate-300 text-center uppercase focus:outline-none focus:border-amber-500"
                />
              </div>

              {/* SFONDO PRINCIPALE */}
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white">Sfondo</span>
                  <div
                    className="w-4 h-4 rounded-full border border-slate-600 shrink-0"
                    style={{ backgroundColor: brandKit.primaryColor }}
                  />
                </div>
                <input
                  type="color"
                  value={brandKit.primaryColor}
                  onChange={(e) => setBrandKit({ ...brandKit, primaryColor: e.target.value })}
                  className="w-full h-9 rounded-lg cursor-pointer bg-transparent border-0"
                />
                <input
                  type="text"
                  value={brandKit.primaryColor.toUpperCase()}
                  onChange={(e) => setBrandKit({ ...brandKit, primaryColor: e.target.value })}
                  className="w-full px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[11px] font-mono text-slate-300 text-center uppercase focus:outline-none focus:border-amber-500"
                />
              </div>

              {/* SFONDO CARD */}
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white">Card / Box</span>
                  <div
                    className="w-4 h-4 rounded-full border border-slate-600 shrink-0"
                    style={{ backgroundColor: brandKit.secondaryColor }}
                  />
                </div>
                <input
                  type="color"
                  value={brandKit.secondaryColor}
                  onChange={(e) => setBrandKit({ ...brandKit, secondaryColor: e.target.value })}
                  className="w-full h-9 rounded-lg cursor-pointer bg-transparent border-0"
                />
                <input
                  type="text"
                  value={brandKit.secondaryColor.toUpperCase()}
                  onChange={(e) => setBrandKit({ ...brandKit, secondaryColor: e.target.value })}
                  className="w-full px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[11px] font-mono text-slate-300 text-center uppercase focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>
          </div>

          {/* SEZIONE 3: TIPOGRAFIA & FONT */}
          <div className="p-5 sm:p-6 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-4 shadow-md">
            <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
              <Type className="w-4 h-4 text-sky-400" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-white font-mono">
                Tipografia & Font
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">
                  Font Titoli
                </label>
                <select
                  value={brandKit.titleFont}
                  onChange={(e) =>
                    setBrandKit({ ...brandKit, titleFont: e.target.value as TitleFontFamily })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 focus:border-amber-400 focus:outline-none text-xs text-white cursor-pointer"
                >
                  <option value="Inter">Inter (Pulito & Moderno)</option>
                  <option value="Outfit">Outfit (Display Tecnico)</option>
                  <option value="Montserrat">Montserrat (Geometria Forte)</option>
                  <option value="Bebas Neue">Bebas Neue (Impatto Condensato)</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">
                  Font Corpo
                </label>
                <select
                  value={brandKit.bodyFont}
                  onChange={(e) =>
                    setBrandKit({ ...brandKit, bodyFont: e.target.value as BodyFontFamily })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 focus:border-amber-400 focus:outline-none text-xs text-white cursor-pointer"
                >
                  <option value="Inter">Inter</option>
                  <option value="Roboto">Roboto</option>
                  <option value="Montserrat">Montserrat</option>
                  <option value="Outfit">Outfit</option>
                </select>
              </div>
            </div>
          </div>

          {/* SEZIONE 4: ANTEPRIMA LIVE BRAND KIT */}
          <div className="p-5 sm:p-6 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3.5 shadow-md">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-emerald-400" />
                <h2 className="text-xs font-bold uppercase tracking-wider text-white font-mono">
                  Anteprima Stile Grafico
                </h2>
              </div>
              <span className="text-[10px] font-mono text-slate-500">Live Preview</span>
            </div>

            <div
              className="rounded-xl p-5 border border-slate-700/60 space-y-3 transition-colors"
              style={{ backgroundColor: brandKit.primaryColor }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {brandKit.logoUrl && brandKit.logoPosition !== 'none' && (
                    <img
                      src={brandKit.logoUrl}
                      alt="Logo anteprima"
                      className="h-6 w-6 object-contain shrink-0"
                    />
                  )}
                  <span
                    className="text-[11px] font-black tracking-wider uppercase truncate"
                    style={{ color: brandKit.accentColor, fontFamily: brandKit.titleFont }}
                  >
                    {brandKit.brandName || 'BRAND NAME'}
                  </span>
                </div>
                <span className="text-[10px] font-mono text-slate-400 truncate">
                  {brandKit.authorHandle}
                </span>
              </div>

              <div
                className="rounded-lg p-3.5 border border-white/10 space-y-1.5"
                style={{ backgroundColor: brandKit.secondaryColor }}
              >
                <p
                  className="text-base font-black text-white leading-tight"
                  style={{ fontFamily: brandKit.titleFont }}
                >
                  Titolo di esempio per{' '}
                  <span style={{ color: brandKit.accentColor }}>slide e copertine</span>
                </p>
                <p
                  className="text-xs text-slate-300 leading-relaxed"
                  style={{ fontFamily: brandKit.bodyFont }}
                >
                  Così appariranno i testi principali, i colori di contrasto e la firma del tuo brand nelle grafiche esportate.
                </p>
              </div>

              <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1">
                <span className="truncate">{brandKit.authorSignature}</span>
                <span className="font-mono opacity-75 shrink-0 ml-2">{brandKit.watermarkText}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
