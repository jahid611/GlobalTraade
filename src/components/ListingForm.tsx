"use client";

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ChevronRight, ChevronLeft, Loader2, ImageIcon, ChevronDown, Check, UploadCloud, Info, ShieldAlert, Sparkles } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { showSuccess, showError, showLoading, dismissToast } from '@/utils/toast';
import { INDUSTRIES, industryOptions } from '@/lib/industries';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { useScrollLock } from '@/hooks/use-scroll-lock';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { uploadListingImage, saveListing, removeListingFiles, listingImageUrls, ListingServiceError } from '@/services/listingService';
import { checkPublicationQuota } from '@/services/planService';
import { Dropdown } from '@/components/PickerKit';
import type { TFunction } from 'i18next';
import { isValidSiret } from '@/lib/siret';
import { lookupSiret, type SiretLookup } from '@/services/sireneService';
import { FormGuide } from '@/components/listing/FormGuide';
import { banSearchUrl, mergeSuggestions, nominatimSearchUrl, suggestionFromBan, suggestionFromNominatim, type AddressSuggestion } from '@/components/listing/address';
import { MARKET_CODES, isMarket, marketOf, type Market } from '@/lib/markets';
import { DEFAULT_COUNTRY, canonicalCountry, countryLabel } from '@/lib/countries';
import { CountrySelect } from '@/components/CountrySelect';
import { CountryFlag } from '@/components/CountryFlag';
import type { Listing } from '@/types/domain';

// Nom d'un pays dans la langue de l'interface (les six langues du site).
const countryName = (code: string, language: string): string => {
  try {
    const name = new Intl.DisplayNames([language], { type: 'region' }).of(code);
    if (name && name !== code) return name;
  } catch { /* langue ou code inconnu du navigateur : on retombe sur la liste des pays */ }
  return countryLabel(code, language);
};

// Saisie en direct de l'identifiant : on applique le nettoyage du pays, en
// gardant l'espace que l'utilisateur vient de taper quand le format en admet
// un (« HRB 123456 »). Sans cela, l'espace serait retiré avant le chiffre suivant.
const cleanIdentifierInput = (market: Market, raw: string): string => {
  const cleaned = market.identifier.clean(raw);
  if (cleaned && /\s$/.test(raw) && market.identifier.clean(`${cleaned} 0`) === `${cleaned} 0`) return `${cleaned} `;
  return cleaned;
};

// Ville, code postal et région de l'adresse choisie (enregistrés avec l'annonce).
type ListingPlace = { region: string | null; city: string | null; postal_code: string | null };
const NO_PLACE: ListingPlace = { region: null, city: null, postal_code: null };

// URL saisie sans schéma (« www.exemple.fr ») -> « https://www.exemple.fr ».
// Une valeur qui porte déjà un schéma est laissée telle quelle.
const normalizeWebsiteUrl = (value: unknown): unknown => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
};

// Étape du formulaire où se trouve chaque champ (pour ramener l'utilisateur
// sur le premier champ en erreur à la soumission).
const FIELD_STEP: Record<string, number> = {
  name: 1, siret: 1, hide_siret: 1, share_financials: 1, industry: 1, website_url: 1,
  address: 2, lat: 2, lng: 2,
  price: 3, revenue_n1: 3, ebitda: 3, revenue_n2: 3, revenue_n3: 3,
  rent: 4, surface: 4, employees: 4, established_year: 4, description: 4, reason_for_selling: 4, lease_details: 4,
  management_type: 5, client_concentration: 5, digital_maturity: 5, market_trend: 5,
};

// Le pays de l'entreprise décide du contrôle de l'identifiant et du caractère
// obligatoire du bail : la France garde exactement ses règles d'origine.
const getListingSchema = (t: TFunction, country: string = DEFAULT_COUNTRY) => {
  const market = marketOf(country);
  const isFrance = market.code === 'FR';
  const currentYear = new Date().getFullYear();
  // Nombre OBLIGATOIRE : un champ vide ("") est rejeté (≠ 0). 0 reste accepté
  // s'il est saisi explicitement. Évite que z.coerce.number() transforme "" en 0.
  const reqNum = (min: number, msg: string) =>
    z.preprocess(
      (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
      z.number({ required_error: msg, invalid_type_error: msg }).min(min, msg)
    );
  return z.object({
    name: z.string().min(2, t('val.name_req')),
    siret: isFrance
      ? z.string().regex(/^[0-9]{14}$/, t('val.siret_req'))
        // la clé de contrôle écarte un numéro inventé ou mal recopié
        .refine(isValidSiret, t('val.siret_key', "Ce numéro SIRET n'existe pas : vérifiez les chiffres sur votre extrait Kbis ou une facture."))
      // hors de France : contrôle du format seulement (pas de registre consultable en ligne)
      : z.string().refine((v) => market.identifier.isValid(v), market.identifier.placeholder
        ? t('val.company_id_format', { defaultValue: "Ce numéro n'a pas le format attendu ({{name}}). Exemple : {{example}}", name: market.identifier.name, example: market.identifier.placeholder })
        : t('val.company_id_required', "Indiquez le numéro officiel d'immatriculation de l'entreprise (5 caractères au moins).")),
    hide_siret: z.boolean().default(false),
    share_financials: z.boolean().default(true),
    industry: z.string().min(2, t('val.industry_req')),
    website_url: z.preprocess(
      normalizeWebsiteUrl,
      z.string().url(t('val.invalid_url', 'URL invalide')).optional().nullable().or(z.literal(""))
    ),
    address: z.string().min(5, t('val.address_req')),
    lat: z.number({ required_error: t('val.address_req') }),
    lng: z.number({ required_error: t('val.address_req') }),
    price: reqNum(1, t('val.price_min')),
    revenue_n1: reqNum(0, t('val.amount_req', 'Montant requis, indiquez 0 si aucun')),
    ebitda: reqNum(-1000000000, t('val.amount_req', 'Montant requis, indiquez 0 si aucun')),
    rent: reqNum(0, t('val.amount_req', 'Montant requis, indiquez 0 si aucun')),
    employees: reqNum(0, t('val.amount_req', 'Champ requis, indiquez 0 si aucun')),
    surface: reqNum(0, t('val.amount_req', 'Champ requis, indiquez 0 si aucun')),
    // Le bail commercial est une notion française : ailleurs, le champ est facultatif.
    lease_details: isFrance
      ? z.string().min(2, t('val.lease_min'))
      : z.string().optional().nullable().or(z.literal("")),
    description: z.string().min(10, t('val.desc_min')),
    reason_for_selling: z.string().optional().nullable().or(z.literal("")),
    established_year: z.coerce.number()
      .min(1700, t('val.year_invalid', { current: currentYear }))
      .max(currentYear, t('val.year_invalid', { current: currentYear }))
      .optional().nullable().or(z.literal("")),
    revenue_n2: z.union([z.number().min(0, t('val.rev_min')), z.literal("")]).optional().nullable(),
    revenue_n3: z.union([z.number().min(0, t('val.rev_min')), z.literal("")]).optional().nullable(),
    management_type: z.string().optional().nullable().or(z.literal("")),
    client_concentration: z.string().optional().nullable().or(z.literal("")),
    digital_maturity: z.string().optional().nullable().or(z.literal("")),
    market_trend: z.string().optional().nullable().or(z.literal("")),
  });
};

type ListingData = z.infer<ReturnType<typeof getListingSchema>>;

// Valeurs de départ d'une NOUVELLE annonce (brouillon préparé par l'assistant Globi).
export type ListingPrefill = Partial<{
  name: string; industry: string; address: string;
  price: number; revenue_n1: number; revenue_n2: number; revenue_n3: number; ebitda: number;
  rent: number; employees: number; surface: number; established_year: number;
  description: string; reason_for_selling: string; lease_details: string;
}>;

interface ListingFormProps { isOpen: boolean; onClose: () => void; onSuccess: () => void; listingToEdit?: Partial<Listing>; prefill?: ListingPrefill; }

const PREFILL_TEXT_FIELDS = ['name', 'description', 'reason_for_selling', 'lease_details'] as const;
const PREFILL_NUMBER_FIELDS = ['price', 'revenue_n1', 'revenue_n2', 'revenue_n3', 'ebitda', 'rent', 'employees', 'surface'] as const;

// Convertit le brouillon dans le format des champs du formulaire : montants en
// nombres entiers, année en chaîne (comme la liste déroulante), secteur ignoré
// s'il n'est pas dans INDUSTRIES. L'adresse n'est pas reprise ici : elle va dans
// le champ de recherche, sans coordonnées, pour que l'utilisateur choisisse une
// suggestion géocodée.
const prefillToFormValues = (prefill: ListingPrefill): Record<string, string | number> => {
  const values: Record<string, string | number> = {};
  for (const key of PREFILL_TEXT_FIELDS) {
    const v = prefill[key];
    if (typeof v === 'string' && v.trim()) values[key] = v.trim();
  }
  for (const key of PREFILL_NUMBER_FIELDS) {
    const v = prefill[key];
    if (typeof v === 'number' && Number.isFinite(v)) values[key] = Math.round(v);
  }
  if (typeof prefill.industry === 'string' && INDUSTRIES.includes(prefill.industry)) values.industry = prefill.industry;
  const year = Math.round(Number(prefill.established_year));
  if (prefill.established_year != null && year >= 1700 && year <= new Date().getFullYear()) values.established_year = String(year);
  return values;
};

const formatNumber = (val: number | string | null | undefined) => {
  if (val === undefined || val === null || val === '') return '';
  const str = String(val);
  const isNegative = str.startsWith('-');
  const digits = str.replace(/\D/g, '');
  if (!digits) return isNegative ? '-' : '';
  const formatted = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return isNegative ? '-' + formatted : formatted;
};

const parseNumber = (val: string) => {
  const raw = val.replace(/[^\d-]/g, '');
  return raw === '-' || raw === '' ? '' : Number(raw);
};

const compressImage = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;
        const MAX_SIZE = 800; 

        if (width > height) {
          if (width > MAX_SIZE) { height *= MAX_SIZE / width; width = MAX_SIZE; }
        } else {
          if (height > MAX_SIZE) { width *= MAX_SIZE / height; height = MAX_SIZE; }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.6));
      };
    };
  });
};

export function ListingForm({ isOpen, onClose, onSuccess, listingToEdit, prefill }: ListingFormProps) {
  useScrollLock(isOpen);
  // Lu à l'ouverture seulement : un changement de `prefill` ne réinitialise pas un formulaire en cours de saisie.
  const prefillRef = useRef(prefill);
  prefillRef.current = prefill;
  const queryClient = useQueryClient();
  const { t, i18n } = useTranslation();
  
  // Pays de l'entreprise : celui de l'annonce modifiée, sinon celui du profil du
  // vendeur s'il fait partie des six marchés, sinon la France.
  const [country, setCountry] = useState<string>(DEFAULT_COUNTRY);
  const [place, setPlace] = useState<ListingPlace>(NO_PLACE);
  const [showAllCountries, setShowAllCountries] = useState(false);
  // Pays de l'adresse choisie, pour savoir s'il faut la redemander quand le pays change.
  const addressCountryRef = useRef<string | null>(null);
  // Le vendeur a choisi lui-même : le pays du profil, lu juste après, ne doit plus l'écraser.
  const countryTouchedRef = useRef(false);
  const market = useMemo(() => marketOf(country), [country]);
  const isFrance = market.code === 'FR';
  const marketKey = market.code.toLowerCase();
  const identifierName = market.code === 'XX' ? t('market.xx.id_name', market.identifier.name) : market.identifier.name;
  const identifierWhat = t(`market.${marketKey}.id_what`, market.identifier.what);

  const [step, setStep] = useState(1);
  const [direction, setDirection] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [addressQuery, setAddressQuery] = useState("");
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [isSearchingAddress, setIsSearchingAddress] = useState(false);
  const [addressSelected, setAddressSelected] = useState(false);
  const [addressNotFound, setAddressNotFound] = useState(false);
  const [isIndustryOpen, setIsIndustryOpen] = useState(false);
  
  const [logoBase64, setLogoBase64] = useState<string | null>(null);
  const [galleryImages, setGalleryImages] = useState<string[]>([]);
  
  const logoInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const schema = useMemo(() => getListingSchema(t, country), [t, country]);
  
  const { register, handleSubmit, setValue, getValues, watch, reset, trigger, control, formState: { errors } } = useForm<ListingData>({ 
    resolver: zodResolver(schema) 
  });
  
  const selectedIndustry = watch('industry');
  const hideSiret = watch('hide_siret');
  // Vérification du SIRET en direct : la clé de contrôle d'abord, puis le
  // registre public dès que les 14 chiffres sont là.
  const siretValue = (watch('siret') || '') as string;
  const [siretCheck, setSiretCheck] = useState<{ status: 'idle' | 'checking' | 'unavailable' } | (SiretLookup & { status: SiretLookup['status'] })>({ status: 'idle' });
  useEffect(() => {
    // Le registre public interrogé est français : aucune recherche pour un autre pays.
    if (!isOpen || !isFrance || !isValidSiret(siretValue)) { setSiretCheck({ status: 'idle' }); return; }
    let cancelled = false;
    setSiretCheck({ status: 'checking' });
    const timer = setTimeout(() => {
      lookupSiret(siretValue)
        .then((r) => { if (!cancelled) setSiretCheck(r); })
        .catch(() => { if (!cancelled) setSiretCheck({ status: 'unavailable' }); });
    }, 350);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [siretValue, isOpen, isFrance]);
  const shareFinancials = watch('share_financials');

  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setShowAllCountries(false);
      countryTouchedRef.current = false;
      if (listingToEdit) {
        const editCountry = canonicalCountry(listingToEdit.country) || DEFAULT_COUNTRY;
        setCountry(editCountry);
        addressCountryRef.current = editCountry;
        setPlace({ region: listingToEdit.region ?? null, city: listingToEdit.city ?? null, postal_code: listingToEdit.postal_code ?? null });
        // Coercition des null/undefined -> "" pour garder des inputs contrôlés
        // (sinon Zod renvoie "expected string, received null" à la validation).
        reset({
          ...listingToEdit,
          hide_siret: Boolean(listingToEdit.hide_siret),
          share_financials: listingToEdit.share_financials !== false,
          website_url: listingToEdit.website_url ?? "",
          reason_for_selling: listingToEdit.reason_for_selling ?? "",
          management_type: listingToEdit.management_type ?? "",
          client_concentration: listingToEdit.client_concentration ?? "",
          digital_maturity: listingToEdit.digital_maturity ?? "",
          market_trend: listingToEdit.market_trend ?? "",
          revenue_n2: listingToEdit.revenue_n2 ?? "",
          revenue_n3: listingToEdit.revenue_n3 ?? "",
          established_year: listingToEdit.established_year ?? "",
          // hors de France le bail est facultatif : une valeur absente reste un champ vide
          ...(editCountry === 'FR' ? {} : { lease_details: listingToEdit.lease_details ?? "" }),
        });
        setAddressQuery(listingToEdit.address || ""); setAddressSelected(true); 
        setLogoBase64(listingToEdit.logo_url || null);
        setGalleryImages(listingToEdit.image_urls || []);
      } else {
        setCountry(DEFAULT_COUNTRY);
        addressCountryRef.current = null;
        setPlace(NO_PLACE);
        const draft = prefillRef.current;
        reset({ name: "", siret: "", hide_siret: false, share_financials: true, industry: "", website_url: "", address: "", price: "" as any, revenue_n1: "" as any, ebitda: "" as any, rent: "" as any, employees: "" as any, surface: "" as any, lease_details: "", description: "", reason_for_selling: "", established_year: "", revenue_n2: "" as any, revenue_n3: "" as any, management_type: "", client_concentration: "", digital_maturity: "", market_trend: "", ...(draft ? prefillToFormValues(draft) as any : {}) });
        setAddressQuery(typeof draft?.address === 'string' ? draft.address.trim() : ""); setAddressSelected(false); setLogoBase64(null); setGalleryImages([]);
      }
    }
  }, [isOpen, listingToEdit, reset]);

  // Nouvelle annonce : on part du pays du profil du vendeur quand c'est l'un des six marchés.
  useEffect(() => {
    if (!isOpen || listingToEdit) return;
    let cancelled = false;
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.user) return;
        const { data } = await supabase.from('profiles').select('country').eq('id', session.user.id).maybeSingle();
        const profileCountry = canonicalCountry((data as { country?: string | null } | null)?.country);
        if (!cancelled && !countryTouchedRef.current && isMarket(profileCountry)) setCountry(profileCountry);
      } catch { /* profil illisible : on reste sur la France */ }
    })();
    return () => { cancelled = true; };
  }, [isOpen, listingToEdit]);

  // Le pays a changé : l'identifiant est remis au format du nouveau pays, puis
  // contrôlé de nouveau s'il était déjà saisi.
  const previousCountryRef = useRef(country);
  useEffect(() => {
    if (previousCountryRef.current === country) return;
    previousCountryRef.current = country;
    if (!isOpen) return;
    const current = String(getValues('siret') || '');
    if (!current) return;
    setValue('siret', marketOf(country).identifier.clean(current), { shouldDirty: true });
    void trigger('siret');
  }, [country, isOpen, getValues, setValue, trigger]);

  // Choix du pays par le vendeur. Une adresse déjà choisie dans un autre pays
  // est effacée : elle sera redemandée à l'étape suivante.
  const chooseCountry = (code: string) => {
    const next = canonicalCountry(code);
    if (!next || next === country) return;
    countryTouchedRef.current = true;
    setCountry(next);
    if (addressSelected && addressCountryRef.current !== next) {
      setAddressQuery(''); setAddressSelected(false); setSuggestions([]);
      setValue('address', '');
      setValue('lat', undefined as unknown as number);
      setValue('lng', undefined as unknown as number);
      setPlace(NO_PLACE);
      addressCountryRef.current = null;
    }
  };

  // Recherche d'adresse, dans le pays de l'entreprise.
  // France : la Base Adresse Nationale d'abord (elle connaît les numéros de rue
  // un par un), puis OpenStreetMap sans limite de pays, pour qu'une adresse
  // située ailleurs reste trouvable.
  // Autres pays : OpenStreetMap, limité au pays choisi.
  useEffect(() => {
    if (!addressQuery || addressSelected) { setSuggestions([]); setAddressNotFound(false); return; }
    const query = addressQuery.trim();
    if (query.length < 3) { setSuggestions([]); setAddressNotFound(false); return; }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsSearchingAddress(true);
      const french: Promise<AddressSuggestion[]> = isFrance
        ? fetch(banSearchUrl(query))
          .then((r) => (r.ok ? r.json() : { features: [] }))
          .then((d) => ((d.features || []) as unknown[]).map(suggestionFromBan).filter((x): x is AddressSuggestion => !!x))
          .catch(() => [])
        : Promise.resolve([]);
      const world: Promise<AddressSuggestion[]> = fetch(nominatimSearchUrl(query, { country: isFrance ? null : country, language: i18n.language }))
        .then((r) => (r.ok ? r.json() : []))
        .then((d) => (Array.isArray(d) ? d : []).map(suggestionFromNominatim).filter((x): x is AddressSuggestion => !!x))
        .catch(() => []);
      const [fr, osm] = await Promise.all([french, world]);
      if (cancelled) return;
      const merged = mergeSuggestions(fr, osm);
      setSuggestions(merged);
      setAddressNotFound(merged.length === 0);
      setIsSearchingAddress(false);
    }, 350);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [addressQuery, addressSelected, country, isFrance, i18n.language]);

  const selectAddress = (suggestion: AddressSuggestion) => {
    setAddressQuery(suggestion.display_name);
    setValue('address', suggestion.display_name, { shouldValidate: true });
    setValue('lat', parseFloat(suggestion.lat), { shouldValidate: true });
    setValue('lng', parseFloat(suggestion.lon), { shouldValidate: true });
    setPlace({ region: suggestion.region, city: suggestion.city, postal_code: suggestion.postal_code });
    setAddressSelected(true); setSuggestions([]);
    // L'adresse fait foi : si elle est dans un autre pays que celui choisi, le
    // pays de l'entreprise suit, et l'identifiant est contrôlé de nouveau
    // (voir l'effet sur `country`).
    const picked = suggestion.country || country;
    addressCountryRef.current = picked;
    if (picked !== country) {
      countryTouchedRef.current = true;
      setCountry(picked);
      showSuccess(t('form.country_switched', {
        defaultValue: "Cette adresse se trouve dans un autre pays : {{country}}. Le pays de votre entreprise a été mis à jour. Vérifiez le numéro de l'entreprise à la première étape.",
        country: countryName(picked, i18n.language),
      }));
    }
  };

  const handleLogoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const compressed = await compressImage(e.target.files[0]);
      setLogoBase64(compressed);
    }
  };

  const handleGalleryChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const remainingSlots = 8 - galleryImages.length;
      if (remainingSlots <= 0) {
        showError(t('val.gallery_limit'));
        return;
      }

      const filesToProcess = Array.from(e.target.files).slice(0, remainingSlots);
      const newImages = [];
      
      for (const file of filesToProcess) {
        const compressed = await compressImage(file);
        newImages.push(compressed);
      }
      
      setGalleryImages(prev => [...prev, ...newImages]);
      
      if (e.target.files.length > remainingSlots) {
        showError(t('val.gallery_limit'));
      }
    }
  };

  const handleNextStep = async () => {
    let fields: (keyof ListingData)[] = [];
    if (step === 1) {
      fields = ['name', 'siret', 'industry', 'website_url'];
      // Le site web est validé à SON étape ; une URL saisie sans schéma est
      // complétée (https://) et le champ mis à jour sous les yeux de l'utilisateur.
      const rawUrl = getValues('website_url');
      const normalizedUrl = normalizeWebsiteUrl(rawUrl);
      if (typeof normalizedUrl === 'string' && normalizedUrl !== rawUrl) setValue('website_url', normalizedUrl);
    }
    else if (step === 2) fields = ['address', 'lat', 'lng'];
    else if (step === 3) fields = ['price', 'revenue_n1', 'ebitda', 'revenue_n2', 'revenue_n3'];
    else if (step === 4) fields = ['rent', 'surface', 'employees', 'description', 'lease_details'];
    
    const isValid = await trigger(fields);
    // Étape 1 : le registre doit connaître l'établissement, et il doit être en activité.
    // (S'il ne répond pas, on laisse passer : l'équipe vérifiera.)
    if (step === 1 && isValid && isFrance && (siretCheck.status === 'not_found' || siretCheck.status === 'closed' || siretCheck.status === 'checking')) {
      if (siretCheck.status !== 'checking') showError(siretCheck.status === 'closed'
        ? t('siret.closed_short', "Cet établissement est fermé d'après le registre public.")
        : t('siret.not_found_short', 'Ce numéro SIRET est introuvable dans le registre public.'));
      return;
    }
    if (isValid) { setDirection(1); setStep(s => Math.min(5, s + 1)); }
  };

  const handlePrevStep = () => { setDirection(-1); setStep(s => Math.max(1, s - 1)); };

  // Soumission refusée par la validation : on ramène à l'étape du premier champ
  // en erreur (sinon le bouton « Valider » ne faisait rien, sans aucun message).
  const onInvalid = (formErrors: Record<string, unknown>) => {
    const steps = Object.keys(formErrors).map(field => FIELD_STEP[field]).filter((n): n is number => typeof n === 'number');
    const target = steps.length > 0 ? Math.min(...steps) : step;
    if (target !== step) { setDirection(target < step ? -1 : 1); setStep(target); }
    showError(t('form.err_invalid_fields', 'Certains champs sont manquants ou invalides. Corrigez-les pour enregistrer votre annonce.'));
  };

  const onSubmit = async (data: ListingData) => {
    setIsSubmitting(true);
    const toastId = showLoading(t('form.saving', 'Enregistrement en cours…'));
    // Images envoyées pendant CET enregistrement : retirées du stockage si
    // l'annonce n'a finalement pas pu être enregistrée.
    const uploadedNow: string[] = [];
    const upload = async (img: string, userId: string) => {
      const url = await uploadListingImage(img, userId);
      if (url !== img) uploadedNow.push(url);
      return url;
    };
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) throw new Error(t('form.err_session', 'Votre session a expiré. Reconnectez-vous puis réessayez.'));

      if (listingToEdit && listingToEdit.owner_id !== session.user.id) {
        throw new ListingServiceError('unauthorized');
      }

      // Quota d'annonces actives (gratuit 1, Pro 5, Business illimité)
      if (!listingToEdit) {
        const quota = await checkPublicationQuota(session.user.id);
        if (!quota.allowed) {
          throw new Error(t('quota.publications_reached', { count: quota.limit, defaultValue_one: 'Limite de {{count}} annonce active atteinte. Passez à une formule supérieure pour publier davantage.', defaultValue_other: 'Limite de {{count}} annonces actives atteinte. Passez à une formule supérieure pour publier davantage.' }));
        }
      }
      
      let finalLogoUrl = logoBase64;
      if (logoBase64 && logoBase64.startsWith('data:image')) {
        finalLogoUrl = await upload(logoBase64, session.user.id);
      }
      const finalGalleryUrls = await Promise.all(galleryImages.map(img => upload(img, session.user.id)));
      
      // Normalisation : "" -> null pour les champs optionnels, nombres propres.
      const nullableText = ['website_url', 'reason_for_selling', 'management_type', 'client_concentration', 'digital_maturity', 'market_trend'] as const;
      const nullableNum = ['revenue_n2', 'revenue_n3'] as const;

      const payload: Record<string, unknown> = {
        ...data,
        owner_id: session.user.id,
        logo_url: finalLogoUrl,
        image_urls: finalGalleryUrls,
        established_year: data.established_year ? Number(data.established_year) : null,
        // identifiant de l'entreprise dans son pays (la colonne garde le nom « siret »)
        siret: market.identifier.clean(data.siret),
        lease_details: data.lease_details ?? '',
        country,
        region: place.region,
        city: place.city,
        postal_code: place.postal_code,
      };
      for (const k of nullableText) {
        const v = payload[k];
        payload[k] = (v === '' || v === undefined) ? null : (typeof v === 'string' ? v.trim() : v);
      }
      for (const k of nullableNum) {
        const v = payload[k];
        payload[k] = (v === '' || v === null || v === undefined) ? null : Number(v);
      }

      await saveListing(payload, listingToEdit?.id, session.user.id);
      // Modification enregistrée : les images retirées de l'annonce (logo
      // remplacé, photos supprimées) quittent aussi le stockage.
      if (listingToEdit) {
        const kept = new Set([finalLogoUrl, ...finalGalleryUrls].filter(Boolean));
        void removeListingFiles(listingImageUrls(listingToEdit).filter((u) => !kept.has(u)));
      }

      await queryClient.invalidateQueries({ queryKey: ['listings'] });
      dismissToast(toastId);
      showSuccess(t('form.success', 'Annonce enregistrée avec succès !'));
      onSuccess(); onClose();
    } catch (e) {
      dismissToast(toastId);
      void removeListingFiles(uploadedNow);
      const raw = String(e?.message || '');
      console.error('saveListing error:', e);
      // On n'expose jamais l'erreur technique brute (colonne SQL, schema cache…) à l'utilisateur.
      let friendly = raw;
      if (e instanceof ListingServiceError) {
        friendly = e.code === 'upload'
          ? t('form.err_upload', "Une image n'a pas pu être envoyée. Vérifiez votre connexion puis réessayez.")
          : t('form.err_perm', "Action non autorisée. Reconnectez-vous puis réessayez.");
      } else if (/column|schema cache|could not find/i.test(raw)) {
        friendly = t('form.err_schema', "Un champ n'a pas pu être enregistré (base de données à mettre à jour). Réessayez ou contactez le support.");
      } else if (/row-level security|permission|not authorized|policy/i.test(raw)) {
        friendly = t('form.err_perm', "Action non autorisée. Reconnectez-vous puis réessayez.");
      } else if (!raw || /fetch|network/i.test(raw)) {
        friendly = t('form.err_network', "Problème de connexion. Vérifiez votre réseau et réessayez.");
      }
      showError(friendly);
    } finally { setIsSubmitting(false); }
  };

  if (!isOpen) return null;

  const getInputClass = (hasError?: boolean) => 
    `w-full bg-transparent border-b pb-2 pt-2 text-xl sm:text-3xl font-light focus:outline-none transition-colors rounded-none px-0 ` + 
    (hasError ? 'border-[#ef4444] text-[#fca5a5] focus:border-[#f87171] placeholder:text-[#ef4444]/40' : 'border-white/20 text-white focus:border-primary placeholder:text-white/10');
    
  const getTextareaClass = (hasError?: boolean) => 
    `w-full bg-transparent border-b pb-2 pt-4 text-lg font-light focus:outline-none transition-colors rounded-none resize-none ` + 
    (hasError ? 'border-[#ef4444] text-[#fca5a5] focus:border-[#f87171] placeholder:text-[#ef4444]/40' : 'border-white/20 text-white focus:border-primary placeholder:text-white/20');
  
  const labelClass = "text-xs sm:text-sm font-bold uppercase tracking-[0.16em] text-white/80 block";

  // Années : de l'année en cours jusqu'à 1700 (décroissant) -> plus de "3012".
  // NB: simple constante (pas de useMemo) car on est APRÈS le `return null` plus
  // haut — un hook ici violerait les Rules of Hooks et planterait à l'ouverture.
  const currentYear = new Date().getFullYear();
  const yearOptions = Array.from({ length: currentYear - 1700 + 1 }, (_, i) => {
    const y = String(currentYear - i);
    return { value: y, label: y };
  });

  // Options des critères "Capital Immatériel" (étape 5)
  const mgmtOptions = [
    { value: 'autonomous', label: t('elite.mgmt_auto', 'Équipe autonome (Le dirigeant est remplaçable)') },
    { value: 'dependent', label: t('elite.mgmt_dep', 'Forte dépendance au dirigeant (Savoir-faire clé)') },
    { value: 'family', label: t('elite.mgmt_fam', 'Entreprise familiale (Plusieurs membres impliqués)') },
  ];
  const clientOptions = [
    { value: 'diversified', label: t('elite.cli_div', 'Clientèle très diversifiée (B2C ou multi-comptes)') },
    { value: 'medium', label: t('elite.cli_med', 'Dépendance modérée (Top 5 clients = 30% du CA)') },
    { value: 'high', label: t('elite.cli_high', 'Forte dépendance (Top 3 clients = 50%+ du CA)') },
  ];
  const digitalOptions = [
    { value: 'high', label: t('elite.dig_high', 'Élevée (CRM, e-commerce, process automatisés)') },
    { value: 'medium', label: t('elite.dig_med', 'Standard (Site web vitrine, compta digitalisée)') },
    { value: 'low', label: t('elite.dig_low', 'Faible (Processus principalement manuels)') },
  ];
  const marketOptions = [
    { value: 'growing', label: t('elite.mkt_grow', 'En forte croissance / Niche très porteuse') },
    { value: 'stable', label: t('elite.mkt_stable', 'Marché mature et stable') },
    { value: 'declining', label: t('elite.mkt_decl', 'Marché en contraction / À réinventer') },
  ];

  // Bouton dropdown façon "champ souligné" (année) et façon "carte" (étape elite)
  const yearBtnClass = "w-full flex items-center justify-between gap-2 bg-transparent border-b border-white/20 pb-2 pt-2 text-xl sm:text-2xl font-light text-white hover:border-white/40 transition-colors rounded-none px-0";
  const eliteBtnClass = "w-full flex items-center justify-between gap-3 bg-white/5 border border-white/10 rounded-2xl px-5 h-14 text-white text-sm sm:text-base font-light text-left hover:border-white/30 transition-colors";

  const Hint = ({ text }: { text: string }) => (
    <span className="text-sm text-white/65 font-light mt-2 leading-relaxed flex items-start gap-2">
      <Info className="w-4 h-4 shrink-0 mt-[3px] text-blue-400/80" />
      {text}
    </span>
  );

  return (
    <div className="lisible fixed inset-0 z-[200]">
      <div className="absolute inset-0 bg-black/55 backdrop-blur-[12px]" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(0,0,0,0.3)_0%,rgba(0,0,0,0.98)_100%)]" />
      <div className="absolute inset-0 bg-gradient-to-b from-[#2b2a2f] via-transparent to-[#2b2a2f]" />

      <div className="fixed top-6 left-6 z-[220] pointer-events-none">
        <img src="/logo.png" alt="Globly" className="h-8 object-contain opacity-80" />
      </div>

      <button onClick={onClose} className="fixed top-6 right-6 w-12 h-12 flex items-center justify-center rounded-full bg-white/5 border border-white/10 text-white/50 hover:text-white hover:bg-white/10 transition-all z-[220] backdrop-blur-md">
        <X className="w-5 h-5" />
      </button>

      <div className="absolute inset-0 overflow-y-auto custom-scrollbar flex z-10">
        {/* Pleine largeur. Sur ordinateur, Globi occupe une colonne à côté du
            formulaire et change de côté à chaque étape ; sur téléphone et
            tablette il se pose au-dessus, en petit. */}
        <div className="w-full m-auto px-5 sm:px-10 lg:px-16 2xl:px-24 pt-20 lg:pt-28 pb-56 flex flex-col lg:flex-row lg:items-start gap-7 lg:gap-14 2xl:gap-20">
          <motion.div
            layout="position"
            transition={{ type: 'spring', damping: 24, stiffness: 190 }}
            className={`w-full lg:w-[360px] xl:w-[420px] shrink-0 lg:sticky lg:top-28 ${step % 2 === 0 ? 'lg:order-2' : 'lg:order-1'}`}
          >
            <FormGuide step={step} t={t} country={country} />
          </motion.div>
          <motion.div
            layout="position"
            transition={{ type: 'spring', damping: 24, stiffness: 190 }}
            className={`w-full min-w-0 flex-1 ${step % 2 === 0 ? 'lg:order-1' : 'lg:order-2'}`}
          >
          <AnimatePresence mode="wait" custom={direction}>
            <motion.div key={step} custom={direction} initial={{ x: direction > 0 ? 40 : -40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: direction < 0 ? 40 : -40, opacity: 0 }} className="w-full flex flex-col text-left">
              
              {step === 1 && (
                <div className="w-full space-y-9 sm:space-y-12">
                  <div className="mb-5 sm:mb-8">
                    <h2 className="text-[1.7rem] sm:text-5xl font-light text-white mb-3 sm:mb-4 tracking-tight leading-tight">{t('form.visual_identity')}</h2>
                    <p className="text-base text-white/50 font-light">{t('form.visual_desc')}</p>
                  </div>

                  {/* Pays de l'entreprise : il décide du numéro demandé et de la recherche d'adresse */}
                  <div>
                    <span id="listing-country-label" className={labelClass}>{t('form.country', "Pays de l'entreprise")}</span>
                    {/* Téléphone : un menu déroulant du site (jamais celui du navigateur), pour gagner de la place */}
                    <Dropdown
                      className="sm:hidden mt-3"
                      buttonClassName="w-full flex items-center justify-between gap-2 h-12 px-4 rounded-2xl bg-white/5 border border-white/15 text-white text-base font-light outline-none focus-visible:border-primary"
                      value={isMarket(country) && !showAllCountries ? country : '__autre'}
                      onChange={(v) => {
                        if (v === '__autre') { setShowAllCountries(true); return; }
                        setShowAllCountries(false); chooseCountry(v);
                      }}
                      options={[
                        ...MARKET_CODES.map((code) => ({ value: code, label: countryName(code, i18n.language), icon: <CountryFlag code={code} className="text-[1.15rem]" /> })),
                        {
                          value: '__autre',
                          label: !isMarket(country) ? countryName(country, i18n.language) : t('form.country_other', 'Autre pays'),
                          icon: <CountryFlag code={isMarket(country) ? null : country} className="text-[1.15rem]" />,
                        },
                      ]}
                    />
                    {/* Ordinateur et tablette : les pays en pastilles, avec leur drapeau */}
                    <div role="radiogroup" aria-labelledby="listing-country-label" className="hidden sm:flex flex-wrap gap-2.5 mt-3">
                      {MARKET_CODES.map((code) => (
                        <button
                          key={code} type="button" role="radio" aria-checked={country === code}
                          onClick={() => { setShowAllCountries(false); chooseCountry(code); }}
                          className={`h-11 pl-3.5 pr-5 rounded-full border text-sm sm:text-base font-light transition-colors inline-flex items-center gap-2 ${country === code ? 'bg-primary/20 border-primary text-white' : 'bg-white/5 border-white/15 text-white/75 hover:border-white/40 hover:text-white'}`}
                        >
                          <CountryFlag code={code} className="text-[1.15rem]" />
                          {countryName(code, i18n.language)}
                        </button>
                      ))}
                      <button
                        type="button" role="radio" aria-checked={!isMarket(country)}
                        onClick={() => setShowAllCountries(true)}
                        className={`h-11 pl-3.5 pr-5 rounded-full border text-sm sm:text-base font-light transition-colors inline-flex items-center gap-2 ${!isMarket(country) ? 'bg-primary/20 border-primary text-white' : 'bg-white/5 border-white/15 text-white/75 hover:border-white/40 hover:text-white'}`}
                      >
                        <CountryFlag code={isMarket(country) ? null : country} className="text-[1.15rem]" />
                        {!isMarket(country) ? countryName(country, i18n.language) : t('form.country_other', 'Autre pays')}
                      </button>
                    </div>
                    {(showAllCountries || !isMarket(country)) && (
                      <div className="mt-4 max-w-md">
                        <CountrySelect value={country} onChange={(code) => { if (code) chooseCountry(code); }} className={eliteBtnClass} />
                      </div>
                    )}
                    <Hint text={t('form.hint_country', "Choisissez le pays où l'entreprise est installée. Le numéro d'entreprise demandé et la recherche d'adresse s'adaptent à ce pays.")} />
                  </div>

                  <div className="flex flex-col sm:flex-row gap-8 mb-8">
                    <div>
                      <label className={labelClass}>{t('form.logo')}</label>
                      <div 
                        onClick={() => logoInputRef.current?.click()}
                        className="w-24 h-24 rounded-full border border-dashed border-white/30 flex items-center justify-center cursor-pointer hover:bg-white/5 transition-colors overflow-hidden group relative mt-2"
                      >
                        {logoBase64 ? (
                          <img src={logoBase64} alt="Logo" className="w-full h-full object-cover" />
                        ) : (
                          <ImageIcon className="w-8 h-8 text-white/30 group-hover:text-white/50" />
                        )}
                      </div>
                      <input type="file" accept="image/*" className="hidden" ref={logoInputRef} onChange={handleLogoChange} />
                      <div className="mt-2 max-w-[200px]">
                        <Hint text={t('form.hint_logo')} />
                      </div>
                    </div>
                    
                    <div className="flex-1 overflow-hidden">
                      <label className={labelClass}>{t('form.gallery')}</label>
                      <div className="flex gap-4 overflow-x-auto pb-2 custom-scrollbar mt-2">
                        {galleryImages.map((img, idx) => (
                          <div key={idx} className="w-24 h-24 rounded-full border border-white/20 shrink-0 relative overflow-hidden group">
                            <img src={img} alt="" className="w-full h-full object-cover" />
                            <button type="button" aria-label={t('form.remove_photo', 'Retirer cette photo')} onClick={() => setGalleryImages(prev => prev.filter((_, i) => i !== idx))} className="absolute top-1 right-1 bg-black/50 p-1 rounded-full opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity">
                              <X className="w-3 h-3 text-white"/>
                            </button>
                          </div>
                        ))}
                        {galleryImages.length < 8 && (
                          <div 
                            onClick={() => galleryInputRef.current?.click()}
                            className="w-24 h-24 rounded-full border border-dashed border-white/30 flex flex-col items-center justify-center cursor-pointer hover:bg-white/5 transition-colors shrink-0 group"
                          >
                            <UploadCloud className="w-6 h-6 text-white/30 group-hover:text-white/50" />
                          </div>
                        )}
                        <input type="file" accept="image/*" multiple className="hidden" ref={galleryInputRef} onChange={handleGalleryChange} />
                      </div>
                      <div className="mt-2">
                        <Hint text={t('form.hint_gallery')} />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className={labelClass}>{t('form.trading_name')}</label>
                    <input {...register('name')} className={getInputClass(!!errors.name)} spellCheck={false} placeholder="Ex: Le Petit Bistro" />
                    <Hint text={t('form.hint_name')} />
                    {errors.name && <span className="text-[#f87171] text-xs mt-2 block">{errors.name.message}</span>}
                  </div>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-12">
                    <div>
                      <label htmlFor="listing-company-id" className={labelClass}>{isFrance ? t('form.siret') : identifierName}</label>
                      <input
                        {...register('siret')}
                        id="listing-company-id"
                        // la saisie est nettoyée au format du pays (France : 14 chiffres, rien d'autre)
                        onChange={(e) => setValue('siret', cleanIdentifierInput(market, e.target.value), { shouldValidate: !!errors.siret, shouldDirty: true })}
                        {...(isFrance ? { maxLength: 17, inputMode: 'numeric' as const, pattern: '[0-9]*' } : { maxLength: 30 })}
                        autoComplete="off"
                        placeholder={market.identifier.placeholder}
                        aria-describedby="siret-status"
                        className={getInputClass(!!errors.siret || siretCheck.status === 'not_found' || siretCheck.status === 'closed')} spellCheck={false}
                      />
                      {/* France : ce que le registre public répond, en direct. Ailleurs : format seulement. */}
                      <div id="siret-status" aria-live="polite" className="mt-2 min-h-[1.25rem] text-sm">
                        {!isFrance && !errors.siret && market.identifier.isValid(siretValue) && (
                          <span className="text-white/70">{t('company_id.format_ok', "Le format est correct. Ce numéro n'a pas encore été vérifié : l'équipe Globly le contrôlera.")}</span>
                        )}
                        {isFrance && siretValue.length > 0 && siretValue.length < 14 && (
                          <span className="text-white/60">{t('siret.count', { defaultValue: '{{n}} chiffres sur 14', n: siretValue.length })}</span>
                        )}
                        {isFrance && siretValue.length === 14 && !isValidSiret(siretValue) && (
                          <span style={{ color: '#f87171' }}>{t('val.siret_key', "Ce numéro SIRET n'existe pas : vérifiez les chiffres sur votre extrait Kbis ou une facture.")}</span>
                        )}
                        {siretCheck.status === 'checking' && (
                          <span className="inline-flex items-center gap-2 text-white/70"><Loader2 className="w-4 h-4 animate-spin" /> {t('siret.checking', 'Vérification dans le registre des entreprises…')}</span>
                        )}
                        {siretCheck.status === 'found' && (
                          <span className="inline-flex items-start gap-2" style={{ color: '#6ee7b7' }}>
                            <Check className="w-4 h-4 mt-0.5 shrink-0" />
                            <span>{t('siret.found', { defaultValue: 'Entreprise trouvée : {{nom}}{{lieu}}', nom: siretCheck.nom || '', lieu: siretCheck.ville ? ` - ${siretCheck.code_postal || ''} ${siretCheck.ville}`.replace('  ', ' ') : '' })}</span>
                          </span>
                        )}
                        {siretCheck.status === 'closed' && (
                          <span style={{ color: '#f87171' }}>{t('siret.closed', { defaultValue: "Cet établissement ({{nom}}) est fermé d'après le registre public. Indiquez le SIRET de l'établissement en activité.", nom: siretCheck.nom || '' })}</span>
                        )}
                        {siretCheck.status === 'not_found' && (
                          <span style={{ color: '#f87171' }}>{t('siret.not_found', "Ce numéro est introuvable dans le registre public des entreprises. Vérifiez-le sur votre extrait Kbis ou une facture.")}</span>
                        )}
                        {siretCheck.status === 'unavailable' && (
                          <span style={{ color: '#fcd34d' }}>{t('siret.unavailable', "Le registre public ne répond pas pour le moment. Vous pouvez continuer : votre numéro sera vérifié par notre équipe.")}</span>
                        )}
                      </div>
                      <Hint text={isFrance
                        ? t('form.hint_siret')
                        : `${identifierWhat} ${t('form.hint_company_id', "Globly ne peut pas consulter le registre de ce pays en ligne : ce numéro sera vérifié par l'équipe Globly. Vous pouvez le masquer ci-dessous pour rester anonyme.")}`} />
                      {errors.siret && (!isFrance || siretValue.length !== 14) && <span className="text-[#f87171] text-xs mt-2 block">{errors.siret.message}</span>}
                      <div className="flex items-center gap-3 mt-4">
                        <div 
                          onClick={() => setValue('hide_siret', !hideSiret)}
                          className={`w-10 h-5 rounded-full transition-colors flex items-center px-1 cursor-pointer ${hideSiret ? 'bg-primary' : 'bg-white/20'}`}
                        >
                          <motion.div animate={{ x: hideSiret ? 20 : 0 }} className="w-3 h-3 bg-white rounded-full" />
                        </div>
                        <span className="text-sm font-light text-white/70">{t('form.hide_siret')}</span>
                      </div>
                      <div className="mt-4">
                        <div className="flex items-center gap-3">
                          <div
                            onClick={() => setValue('share_financials', !shareFinancials)}
                            className={`w-10 h-5 rounded-full transition-colors flex items-center px-1 cursor-pointer shrink-0 ${shareFinancials ? 'bg-primary' : 'bg-white/20'}`}
                          >
                            <motion.div animate={{ x: shareFinancials ? 20 : 0 }} className="w-3 h-3 bg-white rounded-full" />
                          </div>
                          <span className="text-sm font-light text-white/70">{t('form.share_financials', 'Afficher mon CA et mon EBITDA aux acheteurs ayant débloqué la fiche (5 €, Pro ou Business)')}</span>
                        </div>
                        <p className="text-xs font-light text-white/40 mt-1.5 ml-[52px]">
                          {shareFinancials
                            ? t('form.share_financials_on', 'Vos chiffres restent invisibles pour les visiteurs gratuits ; seuls les acheteurs avec accès complet les voient.')
                            : t('form.share_financials_off', 'Désactivé : personne ne voit vos chiffres sur la plateforme (ni le simulateur LBO), vous les communiquez vous-même à qui vous voulez.')}
                        </p>
                      </div>
                    </div>
                    <div>
                      <label className={labelClass}>{t('form.industry')}</label>
                      <Popover open={isIndustryOpen} onOpenChange={setIsIndustryOpen}>
                        <PopoverTrigger asChild>
                          <div className={`${getInputClass(!!errors.industry)} flex justify-between items-center cursor-pointer`}>
                            <span className={selectedIndustry ? 'text-white' : (errors.industry ? 'text-[#fca5a5]' : 'text-white/20')}>
                              {selectedIndustry ? t(`industry.${selectedIndustry}`, { defaultValue: selectedIndustry }) : "..."}
                            </span>
                            <ChevronDown className={`w-6 h-6 opacity-30 ${errors.industry ? 'text-[#f87171]' : ''}`} />
                          </div>
                        </PopoverTrigger>
                        <PopoverContent className="liquid-glass w-[85vw] sm:w-[380px] p-0 border border-white/10 rounded-[1.5rem] overflow-hidden shadow-2xl z-[300]">
                          <Command className="bg-transparent text-white">
                            <CommandInput placeholder={t('filters.search', 'Rechercher...')} className="border-none bg-transparent h-12 px-4 font-light text-sm text-white placeholder:text-white/40 outline-none focus:ring-0" />
                            <CommandList className="max-h-[30vh] custom-scrollbar p-1">
                              <CommandEmpty className="py-4 text-center text-sm text-white/50 font-light">{t('filters.no_results', 'Aucun résultat.')}</CommandEmpty>
                              <CommandGroup>
                                {industryOptions(t).map(({ value: ind, label }) => (
                                  <CommandItem
                                    key={ind}
                                    value={label}
                                    onSelect={() => { setValue('industry', ind, { shouldValidate: true }); setIsIndustryOpen(false); }} 
                                    className="cursor-pointer aria-selected:bg-white/20 aria-selected:text-white data-[selected=true]:bg-white/20 data-[selected=true]:text-white rounded-xl text-sm font-light py-3 px-4 text-white"
                                  >
                                    {t(`industry.${ind}`, { defaultValue: ind })}
                                    {selectedIndustry === ind && <Check className="w-4 h-4 text-primary ml-auto" />}
                                  </CommandItem>
                                ))}
                              </CommandGroup>
                            </CommandList>
                          </Command>
                        </PopoverContent>
                      </Popover>
                      <Hint text={t('form.hint_industry')} />
                      {errors.industry && <span className="text-[#f87171] text-xs mt-2 block">{errors.industry.message}</span>}
                    </div>
                  </div>

                  <div>
                    <label className={labelClass}>{t('form.website')}</label>
                    <input {...register('website_url')} placeholder="https://" className={getInputClass(!!errors.website_url)} spellCheck={false} />
                    <Hint text={t('form.hint_website')} />
                    {errors.website_url && <span className="text-[#f87171] text-xs mt-2 block">{errors.website_url.message}</span>}
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="w-full space-y-9 sm:space-y-12">
                  <div className="mb-5 sm:mb-8">
                    <h2 className="text-[1.7rem] sm:text-5xl font-light text-white mb-3 sm:mb-4 tracking-tight leading-tight">{t('form.location')}</h2>
                  </div>
                  
                  <div className="bg-blue-500/10 border border-blue-500/20 rounded-2xl p-6 flex items-start gap-4">
                    <ShieldAlert className="w-6 h-6 text-blue-400 shrink-0 mt-1" />
                    <div>
                      <h4 className="text-blue-400 font-medium mb-1">{t('form.privacy_notice_title')}</h4>
                      <p className="text-white/60 text-sm font-light leading-relaxed">{t('form.privacy_notice_desc')}</p>
                    </div>
                  </div>

                  <div>
                    <label className={labelClass}>{t('form.address')}</label>
                    <div className="relative w-full mt-2">
                      <input value={addressQuery} onChange={(e) => { setAddressQuery(e.target.value); setAddressSelected(false); }} className={getInputClass(!!errors.address || !!errors.lat)} spellCheck={false} />
                      <Hint text={t('form.hint_address')} />
                      {!isFrance && (
                        <Hint text={t('form.address_country', { defaultValue: "La recherche porte sur ce pays : {{country}}. Pour une entreprise située ailleurs, changez le pays à la première étape.", country: countryName(country, i18n.language) })} />
                      )}
                      {addressNotFound && !addressSelected && (
                        <span className="text-sm mt-2 block" style={{ color: '#fcd34d' }}>
                          {isFrance
                            ? t('form.address_none', "Aucune adresse trouvée. Vérifiez l'orthographe, ou essayez sans le numéro puis avec la ville (ex. : « rue Garibaldi Lyon »).")
                            : t('form.address_none_country', { defaultValue: "Aucune adresse trouvée dans ce pays ({{country}}). Vérifiez l'orthographe, ou essayez sans le numéro puis avec la ville.", country: countryName(country, i18n.language) })}
                        </span>
                      )}
                      {errors.siret && addressSelected && (
                        <span className="text-sm mt-2 block" style={{ color: '#fcd34d' }}>
                          {t('form.company_id_recheck', { defaultValue: "Le numéro saisi à la première étape ne correspond pas au format de ce pays ({{name}}). Revenez à la première étape pour le corriger.", name: identifierName })}
                        </span>
                      )}
                      {errors.address && <span className="text-[#f87171] text-xs mt-2 block">{errors.address.message}</span>}
                      {errors.lat && !errors.address && <span className="text-[#f87171] text-xs mt-2 block">{errors.lat.message}</span>}
                      <AnimatePresence>
                        {suggestions.length > 0 && (
                          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }} className="absolute top-full left-0 w-full mt-4 liquid-glass border border-white/10 rounded-2xl overflow-hidden shadow-2xl z-50">
                            {suggestions.map((sug, i) => (
                              <div key={i} onClick={() => selectAddress(sug)} className="px-6 py-4 hover:bg-white/10 cursor-pointer text-sm font-light text-white/80 transition-colors border-b border-white/5">
                                {sug.display_name}
                              </div>
                            ))}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="w-full space-y-9 sm:space-y-12">
                  <div className="mb-5 sm:mb-8">
                    <h2 className="text-[1.7rem] sm:text-5xl font-light text-white mb-3 sm:mb-4 tracking-tight leading-tight">{t('form.financial_data')}</h2>
                  </div>
                  <div>
                    <label className={labelClass}>{t('form.price')}</label>
                    <Controller name="price" control={control} render={({ field }) => (
                      <input type="text" value={formatNumber(field.value)} onChange={(e) => field.onChange(parseNumber(e.target.value))} className={`${getInputClass(!!errors.price)} text-primary`} />
                    )} />
                    <Hint text={t('form.hint_price')} />
                    {errors.price && <span className="text-[#f87171] text-xs mt-2 block">{errors.price.message}</span>}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-12">
                    <div>
                      <label className={labelClass}>{t('form.revenue_n1')}</label>
                      <Controller name="revenue_n1" control={control} render={({ field }) => (
                        <input type="text" value={formatNumber(field.value)} onChange={(e) => field.onChange(parseNumber(e.target.value))} className={getInputClass(!!errors.revenue_n1)} />
                      )} />
                      <Hint text={t('form.hint_revenue')} />
                      {errors.revenue_n1 && <span className="text-[#f87171] text-xs mt-2 block">{errors.revenue_n1.message}</span>}
                    </div>
                    <div>
                      <label className={labelClass}>{t('form.ebitda')}</label>
                      <Controller name="ebitda" control={control} render={({ field }) => (
                        <input type="text" value={formatNumber(field.value)} onChange={(e) => field.onChange(parseNumber(e.target.value))} className={getInputClass(!!errors.ebitda)} />
                      )} />
                      <Hint text={t('form.hint_ebitda')} />
                      {errors.ebitda && <span className="text-[#f87171] text-xs mt-2 block">{errors.ebitda.message}</span>}
                    </div>
                  </div>

                  <div className="pt-8 border-t border-white/10 mt-8">
                    <h3 className="text-xl font-light text-white mb-2">{t('form.financial_history')}</h3>
                    <p className="text-white/50 text-sm font-light mb-6">{t('form.hint_history')}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-12">
                      <div>
                        <label className={labelClass}>{t('modal.year_n2')}</label>
                        <Controller name="revenue_n2" control={control} render={({ field }) => (
                          <input type="text" value={formatNumber(field.value)} onChange={(e) => field.onChange(parseNumber(e.target.value))} className={getInputClass(!!errors.revenue_n2)} />
                        )} />
                        {errors.revenue_n2 && <span className="text-[#f87171] text-xs mt-2 block">{errors.revenue_n2.message}</span>}
                      </div>
                      <div>
                        <label className={labelClass}>{t('modal.year_n3')}</label>
                        <Controller name="revenue_n3" control={control} render={({ field }) => (
                          <input type="text" value={formatNumber(field.value)} onChange={(e) => field.onChange(parseNumber(e.target.value))} className={getInputClass(!!errors.revenue_n3)} />
                        )} />
                        {errors.revenue_n3 && <span className="text-[#f87171] text-xs mt-2 block">{errors.revenue_n3.message}</span>}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {step === 4 && (
                <div className="w-full space-y-9 sm:space-y-12">
                  <div className="mb-5 sm:mb-8">
                    <h2 className="text-[1.7rem] sm:text-5xl font-light text-white mb-3 sm:mb-4 tracking-tight leading-tight">{t('form.operations')}</h2>
                  </div>
                  
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-8">
                    <div className="col-span-2 sm:col-span-1">
                      <label className={labelClass}>{t('form.rent')}</label>
                      <Controller name="rent" control={control} render={({ field }) => (
                        <input type="text" value={formatNumber(field.value)} onChange={(e) => field.onChange(parseNumber(e.target.value))} className={getInputClass(!!errors.rent)} />
                      )} />
                      <Hint text={t('form.hint_rent')} />
                      {errors.rent && <span className="text-[#f87171] text-xs mt-2 block">{errors.rent.message}</span>}
                    </div>
                    <div className="col-span-1">
                      <label className={labelClass}>{t('form.surface')}</label>
                      <Controller name="surface" control={control} render={({ field }) => (
                        <input type="text" value={formatNumber(field.value)} onChange={(e) => field.onChange(parseNumber(e.target.value))} className={getInputClass(!!errors.surface)} />
                      )} />
                      <Hint text={t('form.hint_surface')} />
                      {errors.surface && <span className="text-[#f87171] text-xs mt-2 block">{errors.surface.message}</span>}
                    </div>
                    <div className="col-span-1">
                      <label className={labelClass}>{t('form.employees')}</label>
                      <Controller name="employees" control={control} render={({ field }) => (
                        <input type="text" value={formatNumber(field.value)} onChange={(e) => field.onChange(parseNumber(e.target.value))} className={getInputClass(!!errors.employees)} />
                      )} />
                      <Hint text={t('form.hint_employees')} />
                      {errors.employees && <span className="text-[#f87171] text-xs mt-2 block">{errors.employees.message}</span>}
                    </div>
                    <div className="col-span-1 sm:col-span-1">
                      <label className={labelClass}>{t('form.established')}</label>
                      <div className="mt-2">
                        <Controller name="established_year" control={control} render={({ field }) => (
                          <Dropdown
                            value={field.value ? String(field.value) : ''}
                            onChange={(v) => field.onChange(v)}
                            options={yearOptions}
                            placeholder={t('form.select_year', 'Choisir une année…')}
                            buttonClassName={yearBtnClass}
                          />
                        )} />
                      </div>
                      <Hint text={t('form.hint_established')} />
                      {errors.established_year && <span className="text-[#f87171] text-xs mt-2 block">{errors.established_year.message}</span>}
                    </div>
                  </div>

                  <div>
                    <label className={labelClass}>{t('form.description')}</label>
                    <textarea {...register('description')} rows={5} className={getTextareaClass(!!errors.description)} />
                    <Hint text={t('form.hint_desc')} />
                    <Hint text={t('agree.seller_hint', "Précisez ce que vous cédez : 100 % de l'entreprise ou une partie, et ce que le prix comprend (stock, matériel, bail ou murs). Le reste se règle ensuite par la messagerie avec le repreneur.")} />
                    {errors.description && <span className="text-[#f87171] text-xs mt-2 block">{errors.description.message}</span>}
                  </div>

                  <div>
                    <label className={labelClass}>{t('form.reason')}</label>
                    <textarea {...register('reason_for_selling')} rows={3} className={getTextareaClass(!!errors.reason_for_selling)} />
                    <Hint text={t('form.hint_reason')} />
                  </div>

                  <div>
                    <label className={labelClass}>{isFrance ? t('form.lease') : t('form.lease_other', "Location des locaux et conditions d'exploitation")}</label>
                    <textarea {...register('lease_details')} rows={3} className={getTextareaClass(!!errors.lease_details)} />
                    <Hint text={isFrance
                      ? t('form.hint_lease')
                      : market.leaseName
                        ? t('form.hint_lease_other', { defaultValue: "Facultatif. Si vous louez vos locaux, indiquez le type de contrat ({{lease}}), sa date de fin et les activités autorisées.", lease: market.leaseName })
                        : t('form.hint_lease_generic', "Facultatif. Si vous louez vos locaux, indiquez le type de contrat, sa date de fin et les activités autorisées.")} />
                    {errors.lease_details && <span className="text-[#f87171] text-xs mt-2 block">{errors.lease_details.message}</span>}
                  </div>
                </div>
              )}

              {/* ETAPE 5: Capital Immatériel / Critères Elite */}
              {step === 5 && (
                <div className="w-full space-y-9 sm:space-y-12">
                  <div className="mb-8">
                    <div className="flex items-center gap-3 mb-2">
                      <div className="w-10 h-10 rounded-xl bg-purple-500/20 flex items-center justify-center border border-purple-500/30 shadow-inner">
                        <Sparkles className="w-5 h-5 text-purple-400" />
                      </div>
                      <h2 className="text-3xl sm:text-5xl font-light text-white tracking-tight">{t('elite.title', 'Capital Immatériel')}</h2>
                    </div>
                    <p className="text-base text-white/50 font-light mt-4">
                      {t('elite.desc', 'Ces informations permettent à notre IA M&A d\'évaluer la qualité opérationnelle de votre entreprise. Ce sont les critères les plus regardés par les repreneurs qualifiés.')}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
                    <div>
                      <label className={labelClass}>{t('elite.management', 'Modèle de Management')}</label>
                      <div className="mt-2">
                        <Controller name="management_type" control={control} render={({ field }) => (
                          <Dropdown value={field.value || ''} onChange={field.onChange} options={mgmtOptions} placeholder={t('elite.select', 'Sélectionnez…')} buttonClassName={eliteBtnClass} />
                        )} />
                      </div>
                      <Hint text={t('elite.mgmt_hint', 'Une équipe autonome augmente significativement la valorisation.')} />
                    </div>

                    <div>
                      <label className={labelClass}>{t('elite.clients', 'Concentration de la Clientèle')}</label>
                      <div className="mt-2">
                        <Controller name="client_concentration" control={control} render={({ field }) => (
                          <Dropdown value={field.value || ''} onChange={field.onChange} options={clientOptions} placeholder={t('elite.select', 'Sélectionnez…')} buttonClassName={eliteBtnClass} />
                        )} />
                      </div>
                      <Hint text={t('elite.cli_hint', 'Une forte dépendance client représente un risque lors d\'une reprise.')} />
                    </div>

                    <div>
                      <label className={labelClass}>{t('elite.digital', 'Maturité Digitale')}</label>
                      <div className="mt-2">
                        <Controller name="digital_maturity" control={control} render={({ field }) => (
                          <Dropdown value={field.value || ''} onChange={field.onChange} options={digitalOptions} placeholder={t('elite.select', 'Sélectionnez…')} buttonClassName={eliteBtnClass} />
                        )} />
                      </div>
                      <Hint text={t('elite.dig_hint', 'Les entreprises digitalisées sont particulièrement prisées.')} />
                    </div>

                    <div>
                      <label className={labelClass}>{t('elite.market', 'Dynamique de Marché')}</label>
                      <div className="mt-2">
                        <Controller name="market_trend" control={control} render={({ field }) => (
                          <Dropdown value={field.value || ''} onChange={field.onChange} options={marketOptions} placeholder={t('elite.select', 'Sélectionnez…')} buttonClassName={eliteBtnClass} />
                        )} />
                      </div>
                      <Hint text={t('elite.mkt_hint', 'Soyez honnête, un marché en contraction peut attirer des spécialistes du retournement.')} />
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
          </motion.div>
        </div>
      </div>

      <div className="absolute bottom-0 left-0 w-full pt-32 pb-8 px-6 bg-gradient-to-t from-[#2b2a2f] via-[#2b2a2f]/90 to-transparent flex flex-col items-center gap-4 z-[210] pointer-events-none">
        <div className="flex items-center gap-4 pointer-events-auto">
          {step > 1 && (
            <Button variant="ghost" onClick={handlePrevStep} className="h-14 px-5 sm:px-6 rounded-full border border-white/25 flex items-center justify-center gap-1.5 text-white/85 hover:text-white transition-all liquid-glass text-base">
              <ChevronLeft className="w-5 h-5" /> {t('form.back', 'Retour')}
            </Button>
          )}
          {step < 5 ? (
            <Button onClick={handleNextStep} className="w-fit h-14 px-8 sm:px-10 rounded-full bg-primary hover:bg-primary/90 border border-white/20 text-white font-medium transition-all flex items-center gap-2 text-base [text-shadow:none]">
              {t('form.next')} <ChevronRight className="w-5 h-5 ml-1" />
            </Button>
          ) : (
            <Button onClick={handleSubmit(onSubmit, onInvalid)} disabled={isSubmitting} className="w-fit h-14 px-8 sm:px-10 rounded-full bg-primary hover:bg-primary/90 border border-white/20 text-white font-medium transition-all flex items-center gap-2 text-base [text-shadow:none]">
              {isSubmitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <>{t('form.validate')} <Check className="w-5 h-5 ml-1" /></>}
            </Button>
          )}
        </div>
        <div className="flex items-center gap-3 pointer-events-auto mt-2" role="img" aria-label={t('guide.step_of', { defaultValue: 'Étape {{n}} sur {{total}}', n: step, total: 5 }) as string}>
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className={`h-1.5 transition-all duration-500 rounded-full ${step === i ? 'w-10 bg-primary' : i < step ? 'w-3 bg-primary/60' : 'w-3 bg-white/25'}`} />
          ))}
          <span className="text-sm text-white/70 ml-1 tabular-nums">{step} / 5</span>
        </div>
      </div>
    </div>
  );
}