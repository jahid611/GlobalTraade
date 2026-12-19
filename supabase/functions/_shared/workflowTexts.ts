// Textes des mails du workflow (suivi des tâches et étapes de la conversation),
// dans les six langues du site. {member} = l'autre personne, {target} = l'annonce
// ou le projet.
import type { Lang } from "./i18n.ts";

export type WorkflowTexts = {
  eyebrow: string;
  memberFallback: string;
  // Une tâche a changé d'état (message « système » du workflow).
  updateSubject: string;   // {member} {target}
  updateTitle: string;
  updateIntro: string;     // {member} {target}
  updateCta: string;
  // Proposition (offre, collaboration) acceptée.
  acceptedSubject: string; // {member} {target}
  acceptedTitle: string;
  acceptedIntro: string;   // {member} {target}
  acceptedNext: string;
  // Proposition refusée.
  declinedSubject: string;
  declinedTitle: string;
  declinedIntro: string;
  declinedNext: string;
  // Toutes les tâches sont terminées.
  successSubject: string;  // {target}
  successTitle: string;
  successIntro: string;    // {member} {target}
  successNext: string;
  stageLabel: string;      // « Nouvelle étape »
  stages: { interest: string; validated: string; success: string; accepted: string; declined: string };
  openWorkflow: string;
  openConversation: string;
};

export const WORKFLOW_TEXTS: Record<Lang, WorkflowTexts> = {
  fr: {
    eyebrow: "Workflow",
    memberFallback: "Votre interlocuteur",
    updateSubject: "{member} a mis à jour le suivi : {target}",
    updateTitle: "Le suivi avance",
    updateIntro: "{member} vient de faire avancer le suivi de **{target}** :",
    updateCta: "Voir le suivi",
    acceptedSubject: "{member} a accepté votre proposition : {target}",
    acceptedTitle: "Proposition acceptée",
    acceptedIntro: "Bonne nouvelle : {member} a accepté votre proposition pour **{target}**.",
    acceptedNext: "Le workflow est maintenant ouvert : vous y suivez ensemble chaque étape, document par document.",
    declinedSubject: "{member} a décliné votre proposition : {target}",
    declinedTitle: "Proposition déclinée",
    declinedIntro: "{member} a décliné votre proposition pour **{target}**.",
    declinedNext: "Vous pouvez poursuivre la discussion et faire une nouvelle proposition.",
    successSubject: "Collaboration réussie : {target}",
    successTitle: "Toutes les étapes sont terminées",
    successIntro: "Avec {member}, vous avez terminé toutes les tâches du suivi de **{target}**.",
    successNext: "Félicitations : la collaboration est un succès.",
    stageLabel: "Nouvelle étape",
    stages: { interest: "Intérêt", validated: "Validé", success: "Réussi", accepted: "Offre acceptée", declined: "Proposition déclinée" },
    openWorkflow: "Ouvrir le workflow",
    openConversation: "Ouvrir la conversation",
  },
  en: {
    eyebrow: "Workflow",
    memberFallback: "Your contact",
    updateSubject: "{member} updated the workflow: {target}",
    updateTitle: "The workflow is moving forward",
    updateIntro: "{member} just moved the workflow for **{target}** forward:",
    updateCta: "See the workflow",
    acceptedSubject: "{member} accepted your proposal: {target}",
    acceptedTitle: "Proposal accepted",
    acceptedIntro: "Good news: {member} accepted your proposal for **{target}**.",
    acceptedNext: "The workflow is now open: follow every step together, document by document.",
    declinedSubject: "{member} declined your proposal: {target}",
    declinedTitle: "Proposal declined",
    declinedIntro: "{member} declined your proposal for **{target}**.",
    declinedNext: "You can keep the conversation going and make a new proposal.",
    successSubject: "Successful collaboration: {target}",
    successTitle: "Every step is complete",
    successIntro: "Together with {member}, you have completed every task in the workflow for **{target}**.",
    successNext: "Congratulations: the collaboration is a success.",
    stageLabel: "New stage",
    stages: { interest: "Interest", validated: "Validated", success: "Success", accepted: "Offer accepted", declined: "Proposal declined" },
    openWorkflow: "Open the workflow",
    openConversation: "Open the conversation",
  },
  es: {
    eyebrow: "Workflow",
    memberFallback: "Su interlocutor",
    updateSubject: "{member} actualizó el seguimiento: {target}",
    updateTitle: "El seguimiento avanza",
    updateIntro: "{member} acaba de avanzar el seguimiento de **{target}**:",
    updateCta: "Ver el seguimiento",
    acceptedSubject: "{member} aceptó su propuesta: {target}",
    acceptedTitle: "Propuesta aceptada",
    acceptedIntro: "Buenas noticias: {member} aceptó su propuesta para **{target}**.",
    acceptedNext: "El workflow ya está abierto: sigan juntos cada etapa, documento por documento.",
    declinedSubject: "{member} rechazó su propuesta: {target}",
    declinedTitle: "Propuesta rechazada",
    declinedIntro: "{member} rechazó su propuesta para **{target}**.",
    declinedNext: "Puede continuar la conversación y hacer una nueva propuesta.",
    successSubject: "Colaboración exitosa: {target}",
    successTitle: "Todas las etapas están terminadas",
    successIntro: "Junto con {member}, ha completado todas las tareas del seguimiento de **{target}**.",
    successNext: "Enhorabuena: la colaboración es un éxito.",
    stageLabel: "Nueva etapa",
    stages: { interest: "Interés", validated: "Validado", success: "Éxito", accepted: "Oferta aceptada", declined: "Propuesta rechazada" },
    openWorkflow: "Abrir el workflow",
    openConversation: "Abrir la conversación",
  },
  it: {
    eyebrow: "Workflow",
    memberFallback: "Il suo interlocutore",
    updateSubject: "{member} ha aggiornato il workflow: {target}",
    updateTitle: "Il workflow va avanti",
    updateIntro: "{member} ha appena fatto avanzare il workflow di **{target}**:",
    updateCta: "Vedi il workflow",
    acceptedSubject: "{member} ha accettato la sua proposta: {target}",
    acceptedTitle: "Proposta accettata",
    acceptedIntro: "Buone notizie: {member} ha accettato la sua proposta per **{target}**.",
    acceptedNext: "Il workflow è ora aperto: seguite insieme ogni fase, documento per documento.",
    declinedSubject: "{member} ha rifiutato la sua proposta: {target}",
    declinedTitle: "Proposta rifiutata",
    declinedIntro: "{member} ha rifiutato la sua proposta per **{target}**.",
    declinedNext: "Può continuare la conversazione e fare una nuova proposta.",
    successSubject: "Collaborazione riuscita: {target}",
    successTitle: "Tutte le fasi sono completate",
    successIntro: "Insieme a {member}, ha completato tutte le attività del workflow di **{target}**.",
    successNext: "Congratulazioni: la collaborazione è un successo.",
    stageLabel: "Nuova fase",
    stages: { interest: "Interesse", validated: "Convalidato", success: "Successo", accepted: "Offerta accettata", declined: "Proposta rifiutata" },
    openWorkflow: "Apri il workflow",
    openConversation: "Apri la conversazione",
  },
  pt: {
    eyebrow: "Workflow",
    memberFallback: "O seu interlocutor",
    updateSubject: "{member} atualizou o acompanhamento: {target}",
    updateTitle: "O acompanhamento avança",
    updateIntro: "{member} acabou de avançar o acompanhamento de **{target}**:",
    updateCta: "Ver o acompanhamento",
    acceptedSubject: "{member} aceitou a sua proposta: {target}",
    acceptedTitle: "Proposta aceite",
    acceptedIntro: "Boas notícias: {member} aceitou a sua proposta para **{target}**.",
    acceptedNext: "O workflow está agora aberto: acompanhem juntos cada etapa, documento a documento.",
    declinedSubject: "{member} recusou a sua proposta: {target}",
    declinedTitle: "Proposta recusada",
    declinedIntro: "{member} recusou a sua proposta para **{target}**.",
    declinedNext: "Pode continuar a conversa e fazer uma nova proposta.",
    successSubject: "Colaboração bem-sucedida: {target}",
    successTitle: "Todas as etapas estão concluídas",
    successIntro: "Juntamente com {member}, concluiu todas as tarefas do acompanhamento de **{target}**.",
    successNext: "Parabéns: a colaboração é um sucesso.",
    stageLabel: "Nova etapa",
    stages: { interest: "Interesse", validated: "Validado", success: "Sucesso", accepted: "Oferta aceite", declined: "Proposta recusada" },
    openWorkflow: "Abrir o workflow",
    openConversation: "Abrir a conversa",
  },
  de: {
    eyebrow: "Workflow",
    memberFallback: "Ihr Gesprächspartner",
    updateSubject: "{member} hat den Workflow aktualisiert: {target}",
    updateTitle: "Der Workflow geht voran",
    updateIntro: "{member} hat den Workflow für **{target}** gerade vorangebracht:",
    updateCta: "Workflow ansehen",
    acceptedSubject: "{member} hat Ihren Vorschlag angenommen: {target}",
    acceptedTitle: "Vorschlag angenommen",
    acceptedIntro: "Gute Nachricht: {member} hat Ihren Vorschlag für **{target}** angenommen.",
    acceptedNext: "Der Workflow ist jetzt offen: Verfolgen Sie gemeinsam jeden Schritt, Dokument für Dokument.",
    declinedSubject: "{member} hat Ihren Vorschlag abgelehnt: {target}",
    declinedTitle: "Vorschlag abgelehnt",
    declinedIntro: "{member} hat Ihren Vorschlag für **{target}** abgelehnt.",
    declinedNext: "Sie können das Gespräch fortsetzen und einen neuen Vorschlag machen.",
    successSubject: "Erfolgreiche Zusammenarbeit: {target}",
    successTitle: "Alle Schritte sind abgeschlossen",
    successIntro: "Gemeinsam mit {member} haben Sie alle Aufgaben im Workflow für **{target}** erledigt.",
    successNext: "Herzlichen Glückwunsch: Die Zusammenarbeit ist ein Erfolg.",
    stageLabel: "Neuer Schritt",
    stages: { interest: "Interesse", validated: "Bestätigt", success: "Erfolg", accepted: "Angebot angenommen", declined: "Vorschlag abgelehnt" },
    openWorkflow: "Workflow öffnen",
    openConversation: "Gespräch öffnen",
  },
};
