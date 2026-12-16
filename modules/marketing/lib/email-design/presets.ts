import { DEFAULT_THEME, blockId, type Block, type Design } from "./types";

/**
 * Les designs de départ, fournis par le code : on part de l'un d'eux, on le
 * modifie, on l'enregistre sous son nom. « Nouveauté : Messages » est la maquette
 * validée le 03/12/2026, refaite en blocs.
 */

const SUPPORT = "https://support.tim-management.co/features";
const b = <T extends Block["type"]>(type: T, rest: Omit<Extract<Block, { type: T }>, "id" | "type">) => ({ id: blockId(), type, ...rest }) as unknown as Block;

type DesignPreset = { key: string; label: string; subject: string; preheader: string; design: () => Design };

export const DESIGN_PRESETS: DesignPreset[] = [
  {
    key: "vierge",
    label: "Page de départ",
    subject: "",
    preheader: "",
    design: () => ({
      theme: { ...DEFAULT_THEME },
      blocks: [
        b("header", { logo: "tim", logoUrl: "", logoSize: "medium", layout: "split", right: "none", note: "", photoUrl: "", photoShape: "round", photoSize: "medium", buttonLabel: "", buttonUrl: "", tint: "#ffffff" }),
        b("hero", { tint: "#e2e9ff", pill: "", title: "Votre titre", text: "Une phrase pour dire l'essentiel.", buttonLabel: "", buttonUrl: "", imageUrl: "", imagePosition: "below", align: "left" }),
        b("text", { text: "Bonjour {{prenom}},\n\nVotre message.", align: "left", size: "normal" }),
        b("button", { label: "En savoir plus", url: "https://", align: "left", style: "accent" }),
        b("signature", { text: "Une question ? Répondez à cet e-mail.\n**L'équipe TIM Management**" }),
      ],
    }),
  },
  {
    key: "messages",
    label: "Nouveauté : les Messages",
    subject: "Nouveau : le chantier a enfin sa messagerie",
    preheader: "Une conversation par chantier, pour le bureau et le terrain.",
    design: () => ({
      theme: { ...DEFAULT_THEME },
      blocks: [
        b("header", { logo: "tim", logoUrl: "", logoSize: "medium", layout: "split", right: "text", note: "Nouveauté · Décembre", photoUrl: "", photoShape: "round", photoSize: "medium", buttonLabel: "", buttonUrl: "", tint: "#ffffff" }),
        b("hero", {
          tint: "#e2e9ff",
          pill: "✨ Nouveau · Mobile & Web",
          title: "Le chantier a enfin\nsa messagerie.",
          text: "Une conversation par chantier, pour le bureau et le terrain.",
          buttonLabel: "Découvrir",
          buttonUrl: `${SUPPORT}/echanger-avec-son-equipe-dans-les-messages`,
          imageUrl: "",
          imagePosition: "below",
          align: "left",
        }),
        b("chat", {
          title: "Chantier Les Terrasses",
          subtitle: "6 membres",
          icon: "🏗️",
          status: "● En ligne",
          statusColor: "#17603a",
          statusTint: "#e3f4ea",
          typing: false,
          typingWho: "",
          messages: [
            { who: "Karim · Chef de chantier", text: "Dalle du niveau 2 coulée 👍", mine: false },
            { who: "", text: "Top, voici le plan pour demain :", mine: true, file: "plan-niveau-2.pdf" },
            { who: "Sophie · Conductrice de travaux", text: "Bien reçu, je transmets à l'électricien.", mine: false },
          ],
        }),
        b("heading", { eyebrow: "Pourquoi", title: "Tout le chantier au même endroit", align: "left" }),
        b("tiles", {
          tiles: [
            { icon: "🏗️", title: "Un fil par chantier", text: "Créé pour vous, avec la bonne équipe.", color: "#e2e9ff" },
            { icon: "📎", title: "Photos & PDF", text: "Classés dans les documents du chantier.", color: "#f5f7ff" },
            { icon: "👥", title: "Groupes", text: "Par équipe, métier ou bureau.", color: "#e3f4ea" },
          ],
        }),
        b("heading", { eyebrow: "Partout", title: "Sur le chantier comme au bureau", align: "left" }),
        b("cards", {
          cards: [
            {
              tag: "📱 Mobile",
              color: "#e0303d",
              tint: "#e2e9ff",
              items: [
                { text: "Toutes ses discussions", url: `${SUPPORT}/consulter-ses-discussions-dans-les-messages` },
                { text: "Une photo ou un PDF en un geste", url: `${SUPPORT}/ecrire-un-message-et-joindre-un-fichier-dans-une-discussion` },
                { text: "Un groupe en quelques secondes", url: `${SUPPORT}/creer-un-groupe-de-discussion` },
              ],
              linkLabel: "Le pas à pas",
              linkUrl: `${SUPPORT}/consulter-ses-discussions-dans-les-messages`,
            },
            {
              tag: "💻 Web",
              color: "#1f4fe0",
              tint: "#f5f7ff",
              items: [
                { text: "Écrire à l'équipe d'un chantier", url: `${SUPPORT}/echanger-avec-son-equipe-dans-les-messages` },
                { text: "Classer une image", url: `${SUPPORT}/partager-des-images-et-des-fichiers-dans-les-messages` },
                { text: "Gérer groupes et membres", url: `${SUPPORT}/gerer-un-groupe-de-discussion-dans-les-messages` },
              ],
              linkLabel: "Le pas à pas",
              linkUrl: `${SUPPORT}/echanger-avec-son-equipe-dans-les-messages`,
            },
          ],
        }),
        b("heading", { eyebrow: "Pour démarrer", title: "Trois gestes", align: "left" }),
        b("steps", { steps: ["Mettez l'application à jour", "Ouvrez l'onglet Messages", "Dites bonjour à votre équipe"], numberStyle: "text", numberFormat: "padded", numberSize: "small", numberColor: "", tint: "#f5f7ff", dividers: true }),
        b("cta", { title: "Prêt à lancer la conversation ?", text: "Déjà inclus dans votre abonnement.", buttonLabel: "Ouvrir", buttonUrl: `${SUPPORT}/echanger-avec-son-equipe-dans-les-messages` }),
        b("signature", { text: "Une question ? Répondez à cet e-mail.\n**L'équipe TIM Management**" }),
      ],
    }),
  },
];
