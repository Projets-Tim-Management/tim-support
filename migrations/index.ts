import * as migration_20260729_130116_initial from './20260729_130116_initial';
import * as migration_20260729_212104_add_client_contacts_and_client_contract from './20260729_212104_add_client_contacts_and_client_contract';
import * as migration_20260729_213846_add_client_status_prospect_en_cours from './20260729_213846_add_client_status_prospect_en_cours';
import * as migration_20260730_063808_remove_client_contact_status from './20260730_063808_remove_client_contact_status';
import * as migration_20260731_101342_add_client_status_rank from './20260731_101342_add_client_status_rank';
import * as migration_20260803_163806_add_client_status_en_test from './20260803_163806_add_client_status_en_test';
import * as migration_20260803_171040_add_mission_steps from './20260803_171040_add_mission_steps';
import * as migration_20260804_153500_add_ticket_identity_fields from './20260804_153500_add_ticket_identity_fields';
import * as migration_20260805_075058_add_ticket_message_cc from './20260805_075058_add_ticket_message_cc';
import * as migration_20260805_152942_add_reward_purchase_price from './20260805_152942_add_reward_purchase_price';
import * as migration_20260805_163141_add_partner_display_name from './20260805_163141_add_partner_display_name';
import * as migration_20260807_091707_add_marketing_journeys from './20260807_091707_add_marketing_journeys';
import * as migration_20260807_093301_add_client_onboarding from './20260807_093301_add_client_onboarding';
import * as migration_20260807_094727_add_site_code_and_required from './20260807_094727_add_site_code_and_required';
import * as migration_20260807_132035_add_client_portal from './20260807_132035_add_client_portal';
import * as migration_20260807_135837_add_journey_emails from './20260807_135837_add_journey_emails';
import * as migration_20260807_141157_add_email_audience_tim from './20260807_141157_add_email_audience_tim';
import * as migration_20260807_143732_rename_and_default_prospect from './20260807_143732_rename_and_default_prospect';
import * as migration_20260807_144358_add_session_mode from './20260807_144358_add_session_mode';
import * as migration_20260807_150235_add_partner_scheduling from './20260807_150235_add_partner_scheduling';
import * as migration_20260807_151751_add_calendar_connections from './20260807_151751_add_calendar_connections';
import * as migration_20260807_154524_add_booking_mode from './20260807_154524_add_booking_mode';
import * as migration_20260811_072415_add_step_auto_validate from './20260811_072415_add_step_auto_validate';
import * as migration_20260812_091752_add_run_email_schedule from './20260812_091752_add_run_email_schedule';
import * as migration_20260812_095100_add_email_send_hour from './20260812_095100_add_email_send_hour';
import * as migration_20260812_105112_add_ticket_journey_run from './20260812_105112_add_ticket_journey_run';
import * as migration_20260813_092355_add_reference_lists_and_reveals from './20260813_092355_add_reference_lists_and_reveals';
import * as migration_20260824_094754_add_client_logo from './20260824_094754_add_client_logo';
import * as migration_20260824_110312_add_session_attendees from './20260824_110312_add_session_attendees';
import * as migration_20260824_120211_switch_licences_to_contacts from './20260824_120211_switch_licences_to_contacts';
import * as migration_20260824_124928_add_tim_access_on_contacts from './20260824_124928_add_tim_access_on_contacts';
import * as migration_20260824_125724_drop_unused_tim_code from './20260824_125724_drop_unused_tim_code';
import * as migration_20260824_160545_drop_credentials_tables from './20260824_160545_drop_credentials_tables';
import * as migration_20260824_173559_add_session_anchor from './20260824_173559_add_session_anchor';
import * as migration_20260825_180214_add_brevo_pipeline from './20260825_180214_add_brevo_pipeline';
import * as migration_20260825_184156_add_client_activities from './20260825_184156_add_client_activities';
import * as migration_20260825_185452_add_task_kind from './20260825_185452_add_task_kind';
import * as migration_20260825_185947_drop_activity_call_meeting from './20260825_185947_drop_activity_call_meeting';
import * as migration_20260825_193258_add_email_templates from './20260825_193258_add_email_templates';
import * as migration_20260825_200521_add_partner_signature from './20260825_200521_add_partner_signature';
import * as migration_20260825_202137_add_template_scope from './20260825_202137_add_template_scope';
import * as migration_20260825_202444_add_activity_attachments from './20260825_202444_add_activity_attachments';
import * as migration_20260827_162151_add_loss_reason from './20260827_162151_add_loss_reason';
import * as migration_20260827_194113_permis_texte_libre from './20260827_194113_permis_texte_libre';
import * as migration_20260828_145142_add_availability_json from './20260828_145142_add_availability_json';
import * as migration_20260828_145201_drop_old_availability from './20260828_145201_drop_old_availability';
import * as migration_20260901_173627_vehicles_papers from './20260901_173627_vehicles_papers';
import * as migration_20260903_050914_ticket_documents from './20260903_050914_ticket_documents';
import * as migration_20260904_070317_add_forms from './20260904_070317_add_forms';
import * as migration_20260904_073045_add_submission_id from './20260904_073045_add_submission_id';
import * as migration_20260904_080651_add_channel_source from './20260904_080651_add_channel_source';
import * as migration_20260904_082455_add_lead_fields from './20260904_082455_add_lead_fields';
import * as migration_20260904_090936_add_loss_reason_a_qualifier from './20260904_090936_add_loss_reason_a_qualifier';
import * as migration_20260904_100019_add_landing_path from './20260904_100019_add_landing_path';
import * as migration_20260904_125117_add_email_suppressions from './20260904_125117_add_email_suppressions';
import * as migration_20260904_150534_add_sequences from './20260904_150534_add_sequences';
import * as migration_20260904_151255_add_message_style from './20260904_151255_add_message_style';
import * as migration_20260904_152828_add_signature_block from './20260904_152828_add_signature_block';
import * as migration_20260904_154155_remove_sequence_signature from './20260904_154155_remove_sequence_signature';
import * as migration_20260904_160912_optional_sequence_cta from './20260904_160912_optional_sequence_cta';
import * as migration_20260904_164301_sequence_reply_and_chaining from './20260904_164301_sequence_reply_and_chaining';
import * as migration_20260904_173847_capture_email_fields from './20260904_173847_capture_email_fields';
import * as migration_20260904_181924_mailbox_connections from './20260904_181924_mailbox_connections';
import * as migration_20260904_203851_mailbox_cursors from './20260904_203851_mailbox_cursors';
import * as migration_20260904_203907_drop_mailbox_history_id from './20260904_203907_drop_mailbox_history_id';
import * as migration_20260904_205309_activity_captured_from from './20260904_205309_activity_captured_from';
import * as migration_20260905_052810_add_chatgpt_channel from './20260905_052810_add_chatgpt_channel';
import * as migration_20260905_065835_add_appearance_global from './20260905_065835_add_appearance_global';
import * as migration_20260908_073221_optional_onboarding_fields from './20260908_073221_optional_onboarding_fields';
import * as migration_20260908_095137_documents_fiche_client from './20260908_095137_documents_fiche_client';
import * as migration_20260908_115341_suivi_developpements from './20260908_115341_suivi_developpements';
import * as migration_20260908_122143_statuts_editables from './20260908_122143_statuts_editables';
import * as migration_20260908_130357_suppression_labels from './20260908_130357_suppression_labels';
import * as migration_20260908_131658_checklist_features from './20260908_131658_checklist_features';
import * as migration_20260908_133413_checklist_sur_developpement from './20260908_133413_checklist_sur_developpement';
import * as migration_20260908_134851_description_texte_simple from './20260908_134851_description_texte_simple';
import * as migration_20260908_140310_assignation_equipe from './20260908_140310_assignation_equipe';
import * as migration_20260908_141025_question_dans_discussion from './20260908_141025_question_dans_discussion';
import * as migration_20260908_142141_commentaire_texte_optionnel from './20260908_142141_commentaire_texte_optionnel';
import * as migration_20260908_145341_assignation_multiple from './20260908_145341_assignation_multiple';
import * as migration_20260908_150127_ordre_importance from './20260908_150127_ordre_importance';
import * as migration_20260908_151148_documents_developpement from './20260908_151148_documents_developpement';
import * as migration_20260908_154930_liens_developpement from './20260908_154930_liens_developpement';
import * as migration_20260908_172250_suppression_features from './20260908_172250_suppression_features';
import * as migration_20260908_173328_ticket_entreprise_cliente from './20260908_173328_ticket_entreprise_cliente';
import * as migration_20260909_074226_espace_client_hors_phase_de_test from './20260909_074226_espace_client_hors_phase_de_test';
import * as migration_20260909_141218_alerte_etape_partenaire from './20260909_141218_alerte_etape_partenaire';
import * as migration_20260909_143014_satisfaction_parcours from './20260909_143014_satisfaction_parcours';
import * as migration_20260909_150344_textes_emails_parcours from './20260909_150344_textes_emails_parcours';
import * as migration_20260909_164004_bilan_fin_de_test from './20260909_164004_bilan_fin_de_test';
import * as migration_20260910_055118_bouton_apres_envoi from './20260910_055118_bouton_apres_envoi';
import * as migration_20260911_094157_add_task_calendar from './20260911_094157_add_task_calendar';
import * as migration_20260911_101500_desarmer_remise_acces_sans_provisionnement from './20260911_101500_desarmer_remise_acces_sans_provisionnement';
import * as migration_20260911_112418_annonce_livraison_aux_demandeurs from './20260911_112418_annonce_livraison_aux_demandeurs';
import * as migration_20260911_112500_role_annonce_sur_termine from './20260911_112500_role_annonce_sur_termine';
import * as migration_20260911_123348_duree_rappel_agenda from './20260911_123348_duree_rappel_agenda';
import * as migration_20260911_130800_motif_a_qualifier_vers_autre from './20260911_130800_motif_a_qualifier_vers_autre';
import * as migration_20260911_130900_retrait_motif_a_qualifier from './20260911_130900_retrait_motif_a_qualifier';
import * as migration_20260915_065605_licences_remise_par_ligne from './20260915_065605_licences_remise_par_ligne';
import * as migration_20260915_072421_periodicite_facturation from './20260915_072421_periodicite_facturation';
import * as migration_20260915_161444_agendas_lecture_seule from './20260915_161444_agendas_lecture_seule';
import * as migration_20260916_102116_validation_mensuelle_rapprochement from './20260916_102116_validation_mensuelle_rapprochement';
import * as migration_20260916_132627_connexions_api from './20260916_132627_connexions_api';
import * as migration_20260916_134810_connexions_api_types_multiples from './20260916_134810_connexions_api_types_multiples';
import * as migration_20260916_140335_connexions_support_global from './20260916_140335_connexions_support_global';
import * as migration_20260916_151848_reserves_entree_lead from './20260916_151848_reserves_entree_lead';
import * as migration_20260916_160333_depense_assistant from './20260916_160333_depense_assistant';
import * as migration_20260916_161320_depense_assistant_mois from './20260916_161320_depense_assistant_mois';
import * as migration_20260916_165418_recherche_par_telephone from './20260916_165418_recherche_par_telephone';
import * as migration_20260917_165244_point_geographique_fiche from './20260917_165244_point_geographique_fiche';
import * as migration_20260918_132910_essais_sans_reponse from './20260918_132910_essais_sans_reponse';
import * as migration_20260928_072057_process_signature from './20260928_072057_process_signature';
import * as migration_20260928_075237_mise_en_production from './20260928_075237_mise_en_production';
import * as migration_20260928_084934_signatures_electroniques from './20260928_084934_signatures_electroniques';
import * as migration_20260928_102222_contrat_modele_et_identite from './20260928_102222_contrat_modele_et_identite';
import * as migration_20260928_103058_page_entreprise from './20260928_103058_page_entreprise';
import * as migration_20260928_110459_contrats_clients from './20260928_110459_contrats_clients';
import * as migration_20260928_112259_contrat_informations from './20260928_112259_contrat_informations';
import * as migration_20260928_115044_apparence_marque from './20260928_115044_apparence_marque';
import * as migration_20260928_121707_signature_pages_paraphees from './20260928_121707_signature_pages_paraphees';
import * as migration_20260928_122759_contresignature_tim from './20260928_122759_contresignature_tim';
import * as migration_20260928_142655_media_depose_par from './20260928_142655_media_depose_par';
import * as migration_20260929_073451_publicite_socle_et_canaux_meta from './20260929_073451_publicite_socle_et_canaux_meta';
import * as migration_20260929_095438_publicite_atelier_de_creas from './20260929_095438_publicite_atelier_de_creas';
import * as migration_20260929_153500_creas_textes_en_copy from './20260929_153500_creas_textes_en_copy';
import * as migration_20260929_161558_agent_de_campagne from './20260929_161558_agent_de_campagne';
import * as migration_20260929_190000_concurrents_par_identifiant_de_page from './20260929_190000_concurrents_par_identifiant_de_page';
import * as migration_20260929_200000_fermer_api_supabase from './20260929_200000_fermer_api_supabase';
import * as migration_20260930_164227_creas_angle_demande from './20260930_164227_creas_angle_demande';
import * as migration_20261001_061405_historique_garde_fous from './20261001_061405_historique_garde_fous';
import * as migration_20261001_071406_formation_socle from './20261001_071406_formation_socle';
import * as migration_20261001_072839_formation_programme_par_parcours from './20261001_072839_formation_programme_par_parcours';
import * as migration_20261001_142616_formation_nom_formateur from './20261001_142616_formation_nom_formateur';
import * as migration_20261001_150918_formation_complement_lieu from './20261001_150918_formation_complement_lieu';
import * as migration_20261001_154228_formation_envois from './20261001_154228_formation_envois';
import * as migration_20261001_161834_formation_envoi_annule from './20261001_161834_formation_envoi_annule';
import * as migration_20261005_070133_historique_rdv_parcours from './20261005_070133_historique_rdv_parcours';
import * as migration_20261012_093439_dev_announce_email from './20261012_093439_dev_announce_email';
import * as migration_20261013_085023_naf_fiche_client from './20261013_085023_naf_fiche_client';
import * as migration_20261013_091314_agent_consignes_carnet from './20261013_091314_agent_consignes_carnet';
import * as migration_20261014_073832_ad_rushes from './20261014_073832_ad_rushes';
import * as migration_20261014_092754_charte_pubs from './20261014_092754_charte_pubs';
import * as migration_20261014_095314_recadrage_rushes from './20261014_095314_recadrage_rushes';
import * as migration_20261014_095747_styles_pubs from './20261014_095747_styles_pubs';
import * as migration_20261014_102048_video_creas from './20261014_102048_video_creas';
import * as migration_20261014_112149_inspirations_musiques from './20261014_112149_inspirations_musiques';
import * as migration_20261014_112244_inspirations_source from './20261014_112244_inspirations_source';
import * as migration_20261014_114057_inspirations_collection from './20261014_114057_inspirations_collection';
import * as migration_20261014_121705_logo_anime from './20261014_121705_logo_anime';
import * as migration_20261014_124815_retouches from './20261014_124815_retouches';
import * as migration_20261014_140652_atelier_elements from './20261014_140652_atelier_elements';
import * as migration_20261014_145538_visage_elements_utilises from './20261014_145538_visage_elements_utilises';
import * as migration_20261015_144532_mesure_ga4 from './20261015_144532_mesure_ga4';
import * as migration_20261016_064745_mesure_ga4_envois from './20261016_064745_mesure_ga4_envois';
import * as migration_20261016_094649_licence_visuel from './20261016_094649_licence_visuel';
import * as migration_20261016_134706_licence_bureau_prestations from './20261016_134706_licence_bureau_prestations';
import * as migration_20261019_082224_dev_potential from './20261019_082224_dev_potential';
import * as migration_20261019_092705_video_views from './20261019_092705_video_views';
import * as migration_20261019_103110_video_views_etapes from './20261019_103110_video_views_etapes';
import * as migration_20261019_104020_form_video from './20261019_104020_form_video';
import * as migration_20261019_105000_video_views_index_v1 from './20261019_105000_video_views_index_v1';
import * as migration_20261019_142352_ads_brief_claude_design from './20261019_142352_ads_brief_claude_design';
import * as migration_20261019_145810_ads_compte_diffusion from './20261019_145810_ads_compte_diffusion';
import * as migration_20261019_152431_ads_publication from './20261019_152431_ads_publication';
import * as migration_20261019_162421_ads_actions_phase2 from './20261019_162421_ads_actions_phase2';
import * as migration_20261023_095743_presentation_bookings from './20261023_095743_presentation_bookings';
import * as migration_20261023_115605_mass_email_campaigns from './20261023_115605_mass_email_campaigns';
import * as migration_20261026_142149_feature_profiles from './20261026_142149_feature_profiles';
import * as migration_20261029_121256_parcours_profil_visuel from './20261029_121256_parcours_profil_visuel';
import * as migration_20261029_125211_suivi_mesure from './20261029_125211_suivi_mesure';
import * as migration_20261029_130118_suivi_alertes from './20261029_130118_suivi_alertes';
import * as migration_20261029_141053_suivi_analyste from './20261029_141053_suivi_analyste';
import * as migration_20261029_155312_suivi_tests from './20261029_155312_suivi_tests';
import * as migration_20261029_160026_suivi_renouvellement from './20261029_160026_suivi_renouvellement';
import * as migration_20261029_161326_suivi_conversions from './20261029_161326_suivi_conversions';
import * as migration_20261029_162202_suivi_ecrans from './20261029_162202_suivi_ecrans';
import * as migration_20261029_174309_feature_profil_admin from './20261029_174309_feature_profil_admin';
import * as migration_20261030_084858_axonaut_invoices from './20261030_084858_axonaut_invoices';
import * as migration_20261030_142449_expense_rules from './20261030_142449_expense_rules';
import * as migration_20261102_064744_team_emails from './20261102_064744_team_emails';
import * as migration_20261102_070400_team_email_client_gagne from './20261102_070400_team_email_client_gagne';
import * as migration_20261104_075548_expense_categories from './20261104_075548_expense_categories';
import * as migration_20261105_074523_licence_moves from './20261105_074523_licence_moves';
import * as migration_20261105_075733_licence_moves_lines from './20261105_075733_licence_moves_lines';
import * as migration_20261105_080201_licence_moves_json from './20261105_080201_licence_moves_json';
import * as migration_20261105_084407_history_pennylane_stamp from './20261105_084407_history_pennylane_stamp';
import * as migration_20261112_092912_equipe_ia from './20261112_092912_equipe_ia';
import * as migration_20261112_095248_equipe_ia_en_service from './20261112_095248_equipe_ia_en_service';
import * as migration_20261112_101903_equipe_ia_conversation from './20261112_101903_equipe_ia_conversation';
import * as migration_20261112_103831_equipe_ia_budget_chef from './20261112_103831_equipe_ia_budget_chef';
import * as migration_20261112_105621_equipe_ia_demandes from './20261112_105621_equipe_ia_demandes';
import * as migration_20261112_112838_equipe_ia_organisation_sea from './20261112_112838_equipe_ia_organisation_sea';
import * as migration_20261112_142127_equipe_ia_methodes from './20261112_142127_equipe_ia_methodes';
import * as migration_20261112_143812_equipe_ia_boucle_de_preuve from './20261112_143812_equipe_ia_boucle_de_preuve';
import * as migration_20261112_144552_equipe_ia_objectifs from './20261112_144552_equipe_ia_objectifs';
import * as migration_20261112_145742_equipe_ia_maitrise from './20261112_145742_equipe_ia_maitrise';
import * as migration_20261112_164226_equipe_seo_victor from './20261112_164226_equipe_seo_victor';
import * as migration_20261112_171059_equipe_seo_ana from './20261112_171059_equipe_seo_ana';
import * as migration_20261112_172402_equipe_seo_guy from './20261112_172402_equipe_seo_guy';
import * as migration_20261112_173116_equipe_seo_paige from './20261112_173116_equipe_seo_paige';
import * as migration_20261112_175107_equipe_seo_georges from './20261112_175107_equipe_seo_georges';
import * as migration_20261112_181240_equipe_seo_robert from './20261112_181240_equipe_seo_robert';
import * as migration_20261112_181647_equipe_seo_linda from './20261112_181647_equipe_seo_linda';
import * as migration_20261113_075211_equipe_seo_cleo from './20261113_075211_equipe_seo_cleo';
import * as migration_20261113_144311_api_en_panne from './20261113_144311_api_en_panne';
import * as migration_20261114_090352_carnet_des_chefs from './20261114_090352_carnet_des_chefs';
import * as migration_20261114_095237_equipe_seo_progresse from './20261114_095237_equipe_seo_progresse';
import * as migration_20261114_102341_feuille_de_route from './20261114_102341_feuille_de_route';
import * as migration_20261114_113201_feuille_de_route_complete from './20261114_113201_feuille_de_route_complete';
import * as migration_20261115_091839_bureau_commercial_fiche_produit from './20261115_091839_bureau_commercial_fiche_produit';
import * as migration_20261116_092416_suppression_recap_publicite from './20261116_092416_suppression_recap_publicite';
import * as migration_20261116_105830_objectifs_atteints_fetes from './20261116_105830_objectifs_atteints_fetes';
import * as migration_20261116_131157_rendez_vous_en_ligne from './20261116_131157_rendez_vous_en_ligne';
import * as migration_20261116_132242_rendez_vous_lieux from './20261116_132242_rendez_vous_lieux';
import * as migration_20261116_133328_rendez_vous_formulaire from './20261116_133328_rendez_vous_formulaire';
import * as migration_20261116_134704_rendez_vous_simplifie from './20261116_134704_rendez_vous_simplifie';
import * as migration_20261116_135347_rendez_vous_creneaux from './20261116_135347_rendez_vous_creneaux';
import * as migration_20261116_141008_comment_nous_a_connus from './20261116_141008_comment_nous_a_connus';
import * as migration_20261116_164235_licence_modules_magasinier from './20261116_164235_licence_modules_magasinier';
import * as migration_20261116_165633_retire_annual_plan from './20261116_165633_retire_annual_plan';
import * as migration_20261117_161015_reponse_email_prospect from './20261117_161015_reponse_email_prospect';
import * as migration_20261117_172836_historique_annuel from './20261117_172836_historique_annuel';
import * as migration_20261118_161041_tableau_articles from './20261118_161041_tableau_articles';
import * as migration_20261118_164202_chiffres_articles from './20261118_164202_chiffres_articles';
import * as migration_20261118_170102_propositions_articles from './20261118_170102_propositions_articles';
import * as migration_20261118_170941_regles_articles from './20261118_170941_regles_articles';
import * as migration_20261118_174731_redaction_articles from './20261118_174731_redaction_articles';
import * as migration_20261118_175921_publication_articles from './20261118_175921_publication_articles';
import * as migration_20261118_180536_suivi_articles from './20261118_180536_suivi_articles';
import * as migration_20261118_184055_fiches_metier from './20261118_184055_fiches_metier';
import * as migration_20261119_070807_notes_seo_geo from './20261119_070807_notes_seo_geo';
import * as migration_20261119_075552_comparateur_concurrents from './20261119_075552_comparateur_concurrents';
import * as migration_20261119_085321_requetes_suivies from './20261119_085321_requetes_suivies';
import * as migration_20261119_104627_visuel_article from './20261119_104627_visuel_article';
import * as migration_20261119_142633_note_v3 from './20261119_142633_note_v3';
import * as migration_20261120_070825_suivi_performance_articles from './20261120_070825_suivi_performance_articles';
import * as migration_20261120_110224_image_fiches_metier from './20261120_110224_image_fiches_metier';
import * as migration_20261202_074535_utilisateurs_tim from './20261202_074535_utilisateurs_tim';
import * as migration_20261202_100639_designs_email from './20261202_100639_designs_email';
import * as migration_20261202_112417_campagnes_par_lots from './20261202_112417_campagnes_par_lots';
import * as migration_20261214_143242_conversions_google_ads from './20261214_143242_conversions_google_ads';
import * as migration_20261214_154514_nuances_degrade_kanban from './20261214_154514_nuances_degrade_kanban';
import * as migration_20261214_184836_previsionnels from './20261214_184836_previsionnels';
import * as migration_20261216_092244_relances_scenes from './20261216_092244_relances_scenes';
import * as migration_20261216_141112_agences_facturees from './20261216_141112_agences_facturees';
import * as migration_20261217_072324_openai_ads_conversions from './20261217_072324_openai_ads_conversions';

export const migrations = [
  {
    up: migration_20260729_130116_initial.up,
    down: migration_20260729_130116_initial.down,
    name: '20260729_130116_initial',
  },
  {
    up: migration_20260729_212104_add_client_contacts_and_client_contract.up,
    down: migration_20260729_212104_add_client_contacts_and_client_contract.down,
    name: '20260729_212104_add_client_contacts_and_client_contract',
  },
  {
    up: migration_20260729_213846_add_client_status_prospect_en_cours.up,
    down: migration_20260729_213846_add_client_status_prospect_en_cours.down,
    name: '20260729_213846_add_client_status_prospect_en_cours',
  },
  {
    up: migration_20260730_063808_remove_client_contact_status.up,
    down: migration_20260730_063808_remove_client_contact_status.down,
    name: '20260730_063808_remove_client_contact_status',
  },
  {
    up: migration_20260731_101342_add_client_status_rank.up,
    down: migration_20260731_101342_add_client_status_rank.down,
    name: '20260731_101342_add_client_status_rank',
  },
  {
    up: migration_20260803_163806_add_client_status_en_test.up,
    down: migration_20260803_163806_add_client_status_en_test.down,
    name: '20260803_163806_add_client_status_en_test',
  },
  {
    up: migration_20260803_171040_add_mission_steps.up,
    down: migration_20260803_171040_add_mission_steps.down,
    name: '20260803_171040_add_mission_steps',
  },
  {
    up: migration_20260804_153500_add_ticket_identity_fields.up,
    down: migration_20260804_153500_add_ticket_identity_fields.down,
    name: '20260804_153500_add_ticket_identity_fields',
  },
  {
    up: migration_20260805_075058_add_ticket_message_cc.up,
    down: migration_20260805_075058_add_ticket_message_cc.down,
    name: '20260805_075058_add_ticket_message_cc',
  },
  {
    up: migration_20260805_152942_add_reward_purchase_price.up,
    down: migration_20260805_152942_add_reward_purchase_price.down,
    name: '20260805_152942_add_reward_purchase_price',
  },
  {
    up: migration_20260805_163141_add_partner_display_name.up,
    down: migration_20260805_163141_add_partner_display_name.down,
    name: '20260805_163141_add_partner_display_name',
  },
  {
    up: migration_20260807_091707_add_marketing_journeys.up,
    down: migration_20260807_091707_add_marketing_journeys.down,
    name: '20260807_091707_add_marketing_journeys',
  },
  {
    up: migration_20260807_093301_add_client_onboarding.up,
    down: migration_20260807_093301_add_client_onboarding.down,
    name: '20260807_093301_add_client_onboarding',
  },
  {
    up: migration_20260807_094727_add_site_code_and_required.up,
    down: migration_20260807_094727_add_site_code_and_required.down,
    name: '20260807_094727_add_site_code_and_required',
  },
  {
    up: migration_20260807_132035_add_client_portal.up,
    down: migration_20260807_132035_add_client_portal.down,
    name: '20260807_132035_add_client_portal',
  },
  {
    up: migration_20260807_135837_add_journey_emails.up,
    down: migration_20260807_135837_add_journey_emails.down,
    name: '20260807_135837_add_journey_emails',
  },
  {
    up: migration_20260807_141157_add_email_audience_tim.up,
    down: migration_20260807_141157_add_email_audience_tim.down,
    name: '20260807_141157_add_email_audience_tim',
  },
  {
    up: migration_20260807_143732_rename_and_default_prospect.up,
    down: migration_20260807_143732_rename_and_default_prospect.down,
    name: '20260807_143732_rename_and_default_prospect',
  },
  {
    up: migration_20260807_144358_add_session_mode.up,
    down: migration_20260807_144358_add_session_mode.down,
    name: '20260807_144358_add_session_mode',
  },
  {
    up: migration_20260807_150235_add_partner_scheduling.up,
    down: migration_20260807_150235_add_partner_scheduling.down,
    name: '20260807_150235_add_partner_scheduling',
  },
  {
    up: migration_20260807_151751_add_calendar_connections.up,
    down: migration_20260807_151751_add_calendar_connections.down,
    name: '20260807_151751_add_calendar_connections',
  },
  {
    up: migration_20260807_154524_add_booking_mode.up,
    down: migration_20260807_154524_add_booking_mode.down,
    name: '20260807_154524_add_booking_mode',
  },
  {
    up: migration_20260811_072415_add_step_auto_validate.up,
    down: migration_20260811_072415_add_step_auto_validate.down,
    name: '20260811_072415_add_step_auto_validate',
  },
  {
    up: migration_20260812_091752_add_run_email_schedule.up,
    down: migration_20260812_091752_add_run_email_schedule.down,
    name: '20260812_091752_add_run_email_schedule',
  },
  {
    up: migration_20260812_095100_add_email_send_hour.up,
    down: migration_20260812_095100_add_email_send_hour.down,
    name: '20260812_095100_add_email_send_hour',
  },
  {
    up: migration_20260812_105112_add_ticket_journey_run.up,
    down: migration_20260812_105112_add_ticket_journey_run.down,
    name: '20260812_105112_add_ticket_journey_run',
  },
  {
    up: migration_20260813_092355_add_reference_lists_and_reveals.up,
    down: migration_20260813_092355_add_reference_lists_and_reveals.down,
    name: '20260813_092355_add_reference_lists_and_reveals',
  },
  {
    up: migration_20260824_094754_add_client_logo.up,
    down: migration_20260824_094754_add_client_logo.down,
    name: '20260824_094754_add_client_logo',
  },
  {
    up: migration_20260824_110312_add_session_attendees.up,
    down: migration_20260824_110312_add_session_attendees.down,
    name: '20260824_110312_add_session_attendees',
  },
  {
    up: migration_20260824_120211_switch_licences_to_contacts.up,
    down: migration_20260824_120211_switch_licences_to_contacts.down,
    name: '20260824_120211_switch_licences_to_contacts',
  },
  {
    up: migration_20260824_124928_add_tim_access_on_contacts.up,
    down: migration_20260824_124928_add_tim_access_on_contacts.down,
    name: '20260824_124928_add_tim_access_on_contacts',
  },
  {
    up: migration_20260824_125724_drop_unused_tim_code.up,
    down: migration_20260824_125724_drop_unused_tim_code.down,
    name: '20260824_125724_drop_unused_tim_code',
  },
  {
    up: migration_20260824_160545_drop_credentials_tables.up,
    down: migration_20260824_160545_drop_credentials_tables.down,
    name: '20260824_160545_drop_credentials_tables',
  },
  {
    up: migration_20260824_173559_add_session_anchor.up,
    down: migration_20260824_173559_add_session_anchor.down,
    name: '20260824_173559_add_session_anchor',
  },
  {
    up: migration_20260825_180214_add_brevo_pipeline.up,
    down: migration_20260825_180214_add_brevo_pipeline.down,
    name: '20260825_180214_add_brevo_pipeline',
  },
  {
    up: migration_20260825_184156_add_client_activities.up,
    down: migration_20260825_184156_add_client_activities.down,
    name: '20260825_184156_add_client_activities',
  },
  {
    up: migration_20260825_185452_add_task_kind.up,
    down: migration_20260825_185452_add_task_kind.down,
    name: '20260825_185452_add_task_kind',
  },
  {
    up: migration_20260825_185947_drop_activity_call_meeting.up,
    down: migration_20260825_185947_drop_activity_call_meeting.down,
    name: '20260825_185947_drop_activity_call_meeting',
  },
  {
    up: migration_20260825_193258_add_email_templates.up,
    down: migration_20260825_193258_add_email_templates.down,
    name: '20260825_193258_add_email_templates',
  },
  {
    up: migration_20260825_200521_add_partner_signature.up,
    down: migration_20260825_200521_add_partner_signature.down,
    name: '20260825_200521_add_partner_signature',
  },
  {
    up: migration_20260825_202137_add_template_scope.up,
    down: migration_20260825_202137_add_template_scope.down,
    name: '20260825_202137_add_template_scope',
  },
  {
    up: migration_20260825_202444_add_activity_attachments.up,
    down: migration_20260825_202444_add_activity_attachments.down,
    name: '20260825_202444_add_activity_attachments',
  },
  {
    up: migration_20260827_162151_add_loss_reason.up,
    down: migration_20260827_162151_add_loss_reason.down,
    name: '20260827_162151_add_loss_reason',
  },
  {
    up: migration_20260827_194113_permis_texte_libre.up,
    down: migration_20260827_194113_permis_texte_libre.down,
    name: '20260827_194113_permis_texte_libre',
  },
  {
    up: migration_20260828_145142_add_availability_json.up,
    down: migration_20260828_145142_add_availability_json.down,
    name: '20260828_145142_add_availability_json',
  },
  {
    up: migration_20260828_145201_drop_old_availability.up,
    down: migration_20260828_145201_drop_old_availability.down,
    name: '20260828_145201_drop_old_availability',
  },
  {
    up: migration_20260901_173627_vehicles_papers.up,
    down: migration_20260901_173627_vehicles_papers.down,
    name: '20260901_173627_vehicles_papers',
  },
  {
    up: migration_20260903_050914_ticket_documents.up,
    down: migration_20260903_050914_ticket_documents.down,
    name: '20260903_050914_ticket_documents',
  },
  {
    up: migration_20260904_070317_add_forms.up,
    down: migration_20260904_070317_add_forms.down,
    name: '20260904_070317_add_forms',
  },
  {
    up: migration_20260904_073045_add_submission_id.up,
    down: migration_20260904_073045_add_submission_id.down,
    name: '20260904_073045_add_submission_id',
  },
  {
    up: migration_20260904_080651_add_channel_source.up,
    down: migration_20260904_080651_add_channel_source.down,
    name: '20260904_080651_add_channel_source',
  },
  {
    up: migration_20260904_082455_add_lead_fields.up,
    down: migration_20260904_082455_add_lead_fields.down,
    name: '20260904_082455_add_lead_fields',
  },
  {
    up: migration_20260904_090936_add_loss_reason_a_qualifier.up,
    down: migration_20260904_090936_add_loss_reason_a_qualifier.down,
    name: '20260904_090936_add_loss_reason_a_qualifier',
  },
  {
    up: migration_20260904_100019_add_landing_path.up,
    down: migration_20260904_100019_add_landing_path.down,
    name: '20260904_100019_add_landing_path',
  },
  {
    up: migration_20260904_125117_add_email_suppressions.up,
    down: migration_20260904_125117_add_email_suppressions.down,
    name: '20260904_125117_add_email_suppressions',
  },
  {
    up: migration_20260904_150534_add_sequences.up,
    down: migration_20260904_150534_add_sequences.down,
    name: '20260904_150534_add_sequences',
  },
  {
    up: migration_20260904_151255_add_message_style.up,
    down: migration_20260904_151255_add_message_style.down,
    name: '20260904_151255_add_message_style',
  },
  {
    up: migration_20260904_152828_add_signature_block.up,
    down: migration_20260904_152828_add_signature_block.down,
    name: '20260904_152828_add_signature_block',
  },
  {
    up: migration_20260904_154155_remove_sequence_signature.up,
    down: migration_20260904_154155_remove_sequence_signature.down,
    name: '20260904_154155_remove_sequence_signature',
  },
  {
    up: migration_20260904_160912_optional_sequence_cta.up,
    down: migration_20260904_160912_optional_sequence_cta.down,
    name: '20260904_160912_optional_sequence_cta',
  },
  {
    up: migration_20260904_164301_sequence_reply_and_chaining.up,
    down: migration_20260904_164301_sequence_reply_and_chaining.down,
    name: '20260904_164301_sequence_reply_and_chaining',
  },
  {
    up: migration_20260904_173847_capture_email_fields.up,
    down: migration_20260904_173847_capture_email_fields.down,
    name: '20260904_173847_capture_email_fields',
  },
  {
    up: migration_20260904_181924_mailbox_connections.up,
    down: migration_20260904_181924_mailbox_connections.down,
    name: '20260904_181924_mailbox_connections',
  },
  {
    up: migration_20260904_203851_mailbox_cursors.up,
    down: migration_20260904_203851_mailbox_cursors.down,
    name: '20260904_203851_mailbox_cursors',
  },
  {
    up: migration_20260904_203907_drop_mailbox_history_id.up,
    down: migration_20260904_203907_drop_mailbox_history_id.down,
    name: '20260904_203907_drop_mailbox_history_id',
  },
  {
    up: migration_20260904_205309_activity_captured_from.up,
    down: migration_20260904_205309_activity_captured_from.down,
    name: '20260904_205309_activity_captured_from',
  },
  {
    up: migration_20260905_052810_add_chatgpt_channel.up,
    down: migration_20260905_052810_add_chatgpt_channel.down,
    name: '20260905_052810_add_chatgpt_channel',
  },
  {
    up: migration_20260905_065835_add_appearance_global.up,
    down: migration_20260905_065835_add_appearance_global.down,
    name: '20260905_065835_add_appearance_global',
  },
  {
    up: migration_20260908_073221_optional_onboarding_fields.up,
    down: migration_20260908_073221_optional_onboarding_fields.down,
    name: '20260908_073221_optional_onboarding_fields',
  },
  {
    up: migration_20260908_095137_documents_fiche_client.up,
    down: migration_20260908_095137_documents_fiche_client.down,
    name: '20260908_095137_documents_fiche_client',
  },
  {
    up: migration_20260908_115341_suivi_developpements.up,
    down: migration_20260908_115341_suivi_developpements.down,
    name: '20260908_115341_suivi_developpements',
  },
  {
    up: migration_20260908_122143_statuts_editables.up,
    down: migration_20260908_122143_statuts_editables.down,
    name: '20260908_122143_statuts_editables',
  },
  {
    up: migration_20260908_130357_suppression_labels.up,
    down: migration_20260908_130357_suppression_labels.down,
    name: '20260908_130357_suppression_labels',
  },
  {
    up: migration_20260908_131658_checklist_features.up,
    down: migration_20260908_131658_checklist_features.down,
    name: '20260908_131658_checklist_features',
  },
  {
    up: migration_20260908_133413_checklist_sur_developpement.up,
    down: migration_20260908_133413_checklist_sur_developpement.down,
    name: '20260908_133413_checklist_sur_developpement',
  },
  {
    up: migration_20260908_134851_description_texte_simple.up,
    down: migration_20260908_134851_description_texte_simple.down,
    name: '20260908_134851_description_texte_simple',
  },
  {
    up: migration_20260908_140310_assignation_equipe.up,
    down: migration_20260908_140310_assignation_equipe.down,
    name: '20260908_140310_assignation_equipe',
  },
  {
    up: migration_20260908_141025_question_dans_discussion.up,
    down: migration_20260908_141025_question_dans_discussion.down,
    name: '20260908_141025_question_dans_discussion',
  },
  {
    up: migration_20260908_142141_commentaire_texte_optionnel.up,
    down: migration_20260908_142141_commentaire_texte_optionnel.down,
    name: '20260908_142141_commentaire_texte_optionnel',
  },
  {
    up: migration_20260908_145341_assignation_multiple.up,
    down: migration_20260908_145341_assignation_multiple.down,
    name: '20260908_145341_assignation_multiple',
  },
  {
    up: migration_20260908_150127_ordre_importance.up,
    down: migration_20260908_150127_ordre_importance.down,
    name: '20260908_150127_ordre_importance',
  },
  {
    up: migration_20260908_151148_documents_developpement.up,
    down: migration_20260908_151148_documents_developpement.down,
    name: '20260908_151148_documents_developpement',
  },
  {
    up: migration_20260908_154930_liens_developpement.up,
    down: migration_20260908_154930_liens_developpement.down,
    name: '20260908_154930_liens_developpement',
  },
  {
    up: migration_20260908_172250_suppression_features.up,
    down: migration_20260908_172250_suppression_features.down,
    name: '20260908_172250_suppression_features',
  },
  {
    up: migration_20260908_173328_ticket_entreprise_cliente.up,
    down: migration_20260908_173328_ticket_entreprise_cliente.down,
    name: '20260908_173328_ticket_entreprise_cliente',
  },
  {
    up: migration_20260909_074226_espace_client_hors_phase_de_test.up,
    down: migration_20260909_074226_espace_client_hors_phase_de_test.down,
    name: '20260909_074226_espace_client_hors_phase_de_test',
  },
  {
    up: migration_20260909_141218_alerte_etape_partenaire.up,
    down: migration_20260909_141218_alerte_etape_partenaire.down,
    name: '20260909_141218_alerte_etape_partenaire',
  },
  {
    up: migration_20260909_143014_satisfaction_parcours.up,
    down: migration_20260909_143014_satisfaction_parcours.down,
    name: '20260909_143014_satisfaction_parcours',
  },
  {
    up: migration_20260909_150344_textes_emails_parcours.up,
    down: migration_20260909_150344_textes_emails_parcours.down,
    name: '20260909_150344_textes_emails_parcours',
  },
  {
    up: migration_20260909_164004_bilan_fin_de_test.up,
    down: migration_20260909_164004_bilan_fin_de_test.down,
    name: '20260909_164004_bilan_fin_de_test',
  },
  {
    up: migration_20260910_055118_bouton_apres_envoi.up,
    down: migration_20260910_055118_bouton_apres_envoi.down,
    name: '20260910_055118_bouton_apres_envoi',
  },
  {
    up: migration_20260911_094157_add_task_calendar.up,
    down: migration_20260911_094157_add_task_calendar.down,
    name: '20260911_094157_add_task_calendar',
  },
  {
    up: migration_20260911_101500_desarmer_remise_acces_sans_provisionnement.up,
    down: migration_20260911_101500_desarmer_remise_acces_sans_provisionnement.down,
    name: '20260911_101500_desarmer_remise_acces_sans_provisionnement',
  },
  {
    up: migration_20260911_112418_annonce_livraison_aux_demandeurs.up,
    down: migration_20260911_112418_annonce_livraison_aux_demandeurs.down,
    name: '20260911_112418_annonce_livraison_aux_demandeurs',
  },
  {
    up: migration_20260911_112500_role_annonce_sur_termine.up,
    down: migration_20260911_112500_role_annonce_sur_termine.down,
    name: '20260911_112500_role_annonce_sur_termine',
  },
  {
    up: migration_20260911_123348_duree_rappel_agenda.up,
    down: migration_20260911_123348_duree_rappel_agenda.down,
    name: '20260911_123348_duree_rappel_agenda',
  },
  {
    up: migration_20260911_130800_motif_a_qualifier_vers_autre.up,
    down: migration_20260911_130800_motif_a_qualifier_vers_autre.down,
    name: '20260911_130800_motif_a_qualifier_vers_autre',
  },
  {
    up: migration_20260911_130900_retrait_motif_a_qualifier.up,
    down: migration_20260911_130900_retrait_motif_a_qualifier.down,
    name: '20260911_130900_retrait_motif_a_qualifier',
  },
  {
    up: migration_20260915_065605_licences_remise_par_ligne.up,
    down: migration_20260915_065605_licences_remise_par_ligne.down,
    name: '20260915_065605_licences_remise_par_ligne',
  },
  {
    up: migration_20260915_072421_periodicite_facturation.up,
    down: migration_20260915_072421_periodicite_facturation.down,
    name: '20260915_072421_periodicite_facturation',
  },
  {
    up: migration_20260915_161444_agendas_lecture_seule.up,
    down: migration_20260915_161444_agendas_lecture_seule.down,
    name: '20260915_161444_agendas_lecture_seule',
  },
  {
    up: migration_20260916_102116_validation_mensuelle_rapprochement.up,
    down: migration_20260916_102116_validation_mensuelle_rapprochement.down,
    name: '20260916_102116_validation_mensuelle_rapprochement',
  },
  {
    up: migration_20260916_132627_connexions_api.up,
    down: migration_20260916_132627_connexions_api.down,
    name: '20260916_132627_connexions_api',
  },
  {
    up: migration_20260916_134810_connexions_api_types_multiples.up,
    down: migration_20260916_134810_connexions_api_types_multiples.down,
    name: '20260916_134810_connexions_api_types_multiples',
  },
  {
    up: migration_20260916_140335_connexions_support_global.up,
    down: migration_20260916_140335_connexions_support_global.down,
    name: '20260916_140335_connexions_support_global',
  },
  {
    up: migration_20260916_151848_reserves_entree_lead.up,
    down: migration_20260916_151848_reserves_entree_lead.down,
    name: '20260916_151848_reserves_entree_lead',
  },
  {
    up: migration_20260916_160333_depense_assistant.up,
    down: migration_20260916_160333_depense_assistant.down,
    name: '20260916_160333_depense_assistant',
  },
  {
    up: migration_20260916_161320_depense_assistant_mois.up,
    down: migration_20260916_161320_depense_assistant_mois.down,
    name: '20260916_161320_depense_assistant_mois',
  },
  {
    up: migration_20260916_165418_recherche_par_telephone.up,
    down: migration_20260916_165418_recherche_par_telephone.down,
    name: '20260916_165418_recherche_par_telephone',
  },
  {
    up: migration_20260917_165244_point_geographique_fiche.up,
    down: migration_20260917_165244_point_geographique_fiche.down,
    name: '20260917_165244_point_geographique_fiche',
  },
  {
    up: migration_20260918_132910_essais_sans_reponse.up,
    down: migration_20260918_132910_essais_sans_reponse.down,
    name: '20260918_132910_essais_sans_reponse',
  },
  {
    up: migration_20260928_072057_process_signature.up,
    down: migration_20260928_072057_process_signature.down,
    name: '20260928_072057_process_signature',
  },
  {
    up: migration_20260928_075237_mise_en_production.up,
    down: migration_20260928_075237_mise_en_production.down,
    name: '20260928_075237_mise_en_production',
  },
  {
    up: migration_20260928_084934_signatures_electroniques.up,
    down: migration_20260928_084934_signatures_electroniques.down,
    name: '20260928_084934_signatures_electroniques',
  },
  {
    up: migration_20260928_102222_contrat_modele_et_identite.up,
    down: migration_20260928_102222_contrat_modele_et_identite.down,
    name: '20260928_102222_contrat_modele_et_identite',
  },
  {
    up: migration_20260928_103058_page_entreprise.up,
    down: migration_20260928_103058_page_entreprise.down,
    name: '20260928_103058_page_entreprise',
  },
  {
    up: migration_20260928_110459_contrats_clients.up,
    down: migration_20260928_110459_contrats_clients.down,
    name: '20260928_110459_contrats_clients',
  },
  {
    up: migration_20260928_112259_contrat_informations.up,
    down: migration_20260928_112259_contrat_informations.down,
    name: '20260928_112259_contrat_informations',
  },
  {
    up: migration_20260928_115044_apparence_marque.up,
    down: migration_20260928_115044_apparence_marque.down,
    name: '20260928_115044_apparence_marque',
  },
  {
    up: migration_20260928_121707_signature_pages_paraphees.up,
    down: migration_20260928_121707_signature_pages_paraphees.down,
    name: '20260928_121707_signature_pages_paraphees',
  },
  {
    up: migration_20260928_122759_contresignature_tim.up,
    down: migration_20260928_122759_contresignature_tim.down,
    name: '20260928_122759_contresignature_tim',
  },
  {
    up: migration_20260928_142655_media_depose_par.up,
    down: migration_20260928_142655_media_depose_par.down,
    name: '20260928_142655_media_depose_par',
  },
  {
    up: migration_20260929_073451_publicite_socle_et_canaux_meta.up,
    down: migration_20260929_073451_publicite_socle_et_canaux_meta.down,
    name: '20260929_073451_publicite_socle_et_canaux_meta',
  },
  {
    up: migration_20260929_095438_publicite_atelier_de_creas.up,
    down: migration_20260929_095438_publicite_atelier_de_creas.down,
    name: '20260929_095438_publicite_atelier_de_creas',
  },
  {
    up: migration_20260929_153500_creas_textes_en_copy.up,
    down: migration_20260929_153500_creas_textes_en_copy.down,
    name: '20260929_153500_creas_textes_en_copy',
  },
  {
    up: migration_20260929_161558_agent_de_campagne.up,
    down: migration_20260929_161558_agent_de_campagne.down,
    name: '20260929_161558_agent_de_campagne',
  },
  {
    up: migration_20260929_190000_concurrents_par_identifiant_de_page.up,
    down: migration_20260929_190000_concurrents_par_identifiant_de_page.down,
    name: '20260929_190000_concurrents_par_identifiant_de_page',
  },
  {
    up: migration_20260929_200000_fermer_api_supabase.up,
    down: migration_20260929_200000_fermer_api_supabase.down,
    name: '20260929_200000_fermer_api_supabase',
  },
  {
    up: migration_20260930_164227_creas_angle_demande.up,
    down: migration_20260930_164227_creas_angle_demande.down,
    name: '20260930_164227_creas_angle_demande',
  },
  {
    up: migration_20261001_061405_historique_garde_fous.up,
    down: migration_20261001_061405_historique_garde_fous.down,
    name: '20261001_061405_historique_garde_fous',
  },
  {
    up: migration_20261001_071406_formation_socle.up,
    down: migration_20261001_071406_formation_socle.down,
    name: '20261001_071406_formation_socle',
  },
  {
    up: migration_20261001_072839_formation_programme_par_parcours.up,
    down: migration_20261001_072839_formation_programme_par_parcours.down,
    name: '20261001_072839_formation_programme_par_parcours',
  },
  {
    up: migration_20261001_142616_formation_nom_formateur.up,
    down: migration_20261001_142616_formation_nom_formateur.down,
    name: '20261001_142616_formation_nom_formateur',
  },
  {
    up: migration_20261001_150918_formation_complement_lieu.up,
    down: migration_20261001_150918_formation_complement_lieu.down,
    name: '20261001_150918_formation_complement_lieu',
  },
  {
    up: migration_20261001_154228_formation_envois.up,
    down: migration_20261001_154228_formation_envois.down,
    name: '20261001_154228_formation_envois',
  },
  {
    up: migration_20261001_161834_formation_envoi_annule.up,
    down: migration_20261001_161834_formation_envoi_annule.down,
    name: '20261001_161834_formation_envoi_annule',
  },
  {
    up: migration_20261005_070133_historique_rdv_parcours.up,
    down: migration_20261005_070133_historique_rdv_parcours.down,
    name: '20261005_070133_historique_rdv_parcours',
  },
  {
    up: migration_20261012_093439_dev_announce_email.up,
    down: migration_20261012_093439_dev_announce_email.down,
    name: '20261012_093439_dev_announce_email',
  },
  {
    up: migration_20261013_085023_naf_fiche_client.up,
    down: migration_20261013_085023_naf_fiche_client.down,
    name: '20261013_085023_naf_fiche_client',
  },
  {
    up: migration_20261013_091314_agent_consignes_carnet.up,
    down: migration_20261013_091314_agent_consignes_carnet.down,
    name: '20261013_091314_agent_consignes_carnet',
  },
  {
    up: migration_20261014_073832_ad_rushes.up,
    down: migration_20261014_073832_ad_rushes.down,
    name: '20261014_073832_ad_rushes',
  },
  {
    up: migration_20261014_092754_charte_pubs.up,
    down: migration_20261014_092754_charte_pubs.down,
    name: '20261014_092754_charte_pubs',
  },
  {
    up: migration_20261014_095314_recadrage_rushes.up,
    down: migration_20261014_095314_recadrage_rushes.down,
    name: '20261014_095314_recadrage_rushes',
  },
  {
    up: migration_20261014_095747_styles_pubs.up,
    down: migration_20261014_095747_styles_pubs.down,
    name: '20261014_095747_styles_pubs',
  },
  {
    up: migration_20261014_102048_video_creas.up,
    down: migration_20261014_102048_video_creas.down,
    name: '20261014_102048_video_creas',
  },
  {
    up: migration_20261014_112149_inspirations_musiques.up,
    down: migration_20261014_112149_inspirations_musiques.down,
    name: '20261014_112149_inspirations_musiques',
  },
  {
    up: migration_20261014_112244_inspirations_source.up,
    down: migration_20261014_112244_inspirations_source.down,
    name: '20261014_112244_inspirations_source',
  },
  {
    up: migration_20261014_114057_inspirations_collection.up,
    down: migration_20261014_114057_inspirations_collection.down,
    name: '20261014_114057_inspirations_collection',
  },
  {
    up: migration_20261014_121705_logo_anime.up,
    down: migration_20261014_121705_logo_anime.down,
    name: '20261014_121705_logo_anime',
  },
  {
    up: migration_20261014_124815_retouches.up,
    down: migration_20261014_124815_retouches.down,
    name: '20261014_124815_retouches',
  },
  {
    up: migration_20261014_140652_atelier_elements.up,
    down: migration_20261014_140652_atelier_elements.down,
    name: '20261014_140652_atelier_elements',
  },
  {
    up: migration_20261014_145538_visage_elements_utilises.up,
    down: migration_20261014_145538_visage_elements_utilises.down,
    name: '20261014_145538_visage_elements_utilises',
  },
  {
    up: migration_20261015_144532_mesure_ga4.up,
    down: migration_20261015_144532_mesure_ga4.down,
    name: '20261015_144532_mesure_ga4',
  },
  {
    up: migration_20261016_064745_mesure_ga4_envois.up,
    down: migration_20261016_064745_mesure_ga4_envois.down,
    name: '20261016_064745_mesure_ga4_envois',
  },
  {
    up: migration_20261016_094649_licence_visuel.up,
    down: migration_20261016_094649_licence_visuel.down,
    name: '20261016_094649_licence_visuel',
  },
  {
    up: migration_20261016_134706_licence_bureau_prestations.up,
    down: migration_20261016_134706_licence_bureau_prestations.down,
    name: '20261016_134706_licence_bureau_prestations',
  },
  {
    up: migration_20261019_082224_dev_potential.up,
    down: migration_20261019_082224_dev_potential.down,
    name: '20261019_082224_dev_potential',
  },
  {
    up: migration_20261019_092705_video_views.up,
    down: migration_20261019_092705_video_views.down,
    name: '20261019_092705_video_views',
  },
  {
    up: migration_20261019_103110_video_views_etapes.up,
    down: migration_20261019_103110_video_views_etapes.down,
    name: '20261019_103110_video_views_etapes',
  },
  {
    up: migration_20261019_104020_form_video.up,
    down: migration_20261019_104020_form_video.down,
    name: '20261019_104020_form_video',
  },
  {
    up: migration_20261019_105000_video_views_index_v1.up,
    down: migration_20261019_105000_video_views_index_v1.down,
    name: '20261019_105000_video_views_index_v1',
  },
  {
    up: migration_20261019_142352_ads_brief_claude_design.up,
    down: migration_20261019_142352_ads_brief_claude_design.down,
    name: '20261019_142352_ads_brief_claude_design',
  },
  {
    up: migration_20261019_145810_ads_compte_diffusion.up,
    down: migration_20261019_145810_ads_compte_diffusion.down,
    name: '20261019_145810_ads_compte_diffusion',
  },
  {
    up: migration_20261019_152431_ads_publication.up,
    down: migration_20261019_152431_ads_publication.down,
    name: '20261019_152431_ads_publication',
  },
  {
    up: migration_20261019_162421_ads_actions_phase2.up,
    down: migration_20261019_162421_ads_actions_phase2.down,
    name: '20261019_162421_ads_actions_phase2',
  },
  {
    up: migration_20261023_095743_presentation_bookings.up,
    down: migration_20261023_095743_presentation_bookings.down,
    name: '20261023_095743_presentation_bookings',
  },
  {
    up: migration_20261023_115605_mass_email_campaigns.up,
    down: migration_20261023_115605_mass_email_campaigns.down,
    name: '20261023_115605_mass_email_campaigns',
  },
  {
    up: migration_20261026_142149_feature_profiles.up,
    down: migration_20261026_142149_feature_profiles.down,
    name: '20261026_142149_feature_profiles',
  },
  {
    up: migration_20261029_121256_parcours_profil_visuel.up,
    down: migration_20261029_121256_parcours_profil_visuel.down,
    name: '20261029_121256_parcours_profil_visuel',
  },
  {
    up: migration_20261029_125211_suivi_mesure.up,
    down: migration_20261029_125211_suivi_mesure.down,
    name: '20261029_125211_suivi_mesure',
  },
  {
    up: migration_20261029_130118_suivi_alertes.up,
    down: migration_20261029_130118_suivi_alertes.down,
    name: '20261029_130118_suivi_alertes',
  },
  {
    up: migration_20261029_141053_suivi_analyste.up,
    down: migration_20261029_141053_suivi_analyste.down,
    name: '20261029_141053_suivi_analyste',
  },
  {
    up: migration_20261029_155312_suivi_tests.up,
    down: migration_20261029_155312_suivi_tests.down,
    name: '20261029_155312_suivi_tests',
  },
  {
    up: migration_20261029_160026_suivi_renouvellement.up,
    down: migration_20261029_160026_suivi_renouvellement.down,
    name: '20261029_160026_suivi_renouvellement',
  },
  {
    up: migration_20261029_161326_suivi_conversions.up,
    down: migration_20261029_161326_suivi_conversions.down,
    name: '20261029_161326_suivi_conversions',
  },
  {
    up: migration_20261029_162202_suivi_ecrans.up,
    down: migration_20261029_162202_suivi_ecrans.down,
    name: '20261029_162202_suivi_ecrans',
  },
  {
    up: migration_20261029_174309_feature_profil_admin.up,
    down: migration_20261029_174309_feature_profil_admin.down,
    name: '20261029_174309_feature_profil_admin',
  },
  {
    up: migration_20261030_084858_axonaut_invoices.up,
    down: migration_20261030_084858_axonaut_invoices.down,
    name: '20261030_084858_axonaut_invoices',
  },
  {
    up: migration_20261030_142449_expense_rules.up,
    down: migration_20261030_142449_expense_rules.down,
    name: '20261030_142449_expense_rules',
  },
  {
    up: migration_20261102_064744_team_emails.up,
    down: migration_20261102_064744_team_emails.down,
    name: '20261102_064744_team_emails',
  },
  {
    up: migration_20261102_070400_team_email_client_gagne.up,
    down: migration_20261102_070400_team_email_client_gagne.down,
    name: '20261102_070400_team_email_client_gagne',
  },
  {
    up: migration_20261104_075548_expense_categories.up,
    down: migration_20261104_075548_expense_categories.down,
    name: '20261104_075548_expense_categories',
  },
  {
    up: migration_20261105_074523_licence_moves.up,
    down: migration_20261105_074523_licence_moves.down,
    name: '20261105_074523_licence_moves',
  },
  {
    up: migration_20261105_075733_licence_moves_lines.up,
    down: migration_20261105_075733_licence_moves_lines.down,
    name: '20261105_075733_licence_moves_lines',
  },
  {
    up: migration_20261105_080201_licence_moves_json.up,
    down: migration_20261105_080201_licence_moves_json.down,
    name: '20261105_080201_licence_moves_json',
  },
  {
    up: migration_20261105_084407_history_pennylane_stamp.up,
    down: migration_20261105_084407_history_pennylane_stamp.down,
    name: '20261105_084407_history_pennylane_stamp',
  },
  {
    up: migration_20261112_092912_equipe_ia.up,
    down: migration_20261112_092912_equipe_ia.down,
    name: '20261112_092912_equipe_ia',
  },
  {
    up: migration_20261112_095248_equipe_ia_en_service.up,
    down: migration_20261112_095248_equipe_ia_en_service.down,
    name: '20261112_095248_equipe_ia_en_service',
  },
  {
    up: migration_20261112_101903_equipe_ia_conversation.up,
    down: migration_20261112_101903_equipe_ia_conversation.down,
    name: '20261112_101903_equipe_ia_conversation',
  },
  {
    up: migration_20261112_103831_equipe_ia_budget_chef.up,
    down: migration_20261112_103831_equipe_ia_budget_chef.down,
    name: '20261112_103831_equipe_ia_budget_chef',
  },
  {
    up: migration_20261112_105621_equipe_ia_demandes.up,
    down: migration_20261112_105621_equipe_ia_demandes.down,
    name: '20261112_105621_equipe_ia_demandes',
  },
  {
    up: migration_20261112_112838_equipe_ia_organisation_sea.up,
    down: migration_20261112_112838_equipe_ia_organisation_sea.down,
    name: '20261112_112838_equipe_ia_organisation_sea',
  },
  {
    up: migration_20261112_142127_equipe_ia_methodes.up,
    down: migration_20261112_142127_equipe_ia_methodes.down,
    name: '20261112_142127_equipe_ia_methodes',
  },
  {
    up: migration_20261112_143812_equipe_ia_boucle_de_preuve.up,
    down: migration_20261112_143812_equipe_ia_boucle_de_preuve.down,
    name: '20261112_143812_equipe_ia_boucle_de_preuve',
  },
  {
    up: migration_20261112_144552_equipe_ia_objectifs.up,
    down: migration_20261112_144552_equipe_ia_objectifs.down,
    name: '20261112_144552_equipe_ia_objectifs',
  },
  {
    up: migration_20261112_145742_equipe_ia_maitrise.up,
    down: migration_20261112_145742_equipe_ia_maitrise.down,
    name: '20261112_145742_equipe_ia_maitrise',
  },
  {
    up: migration_20261112_164226_equipe_seo_victor.up,
    down: migration_20261112_164226_equipe_seo_victor.down,
    name: '20261112_164226_equipe_seo_victor',
  },
  {
    up: migration_20261112_171059_equipe_seo_ana.up,
    down: migration_20261112_171059_equipe_seo_ana.down,
    name: '20261112_171059_equipe_seo_ana',
  },
  {
    up: migration_20261112_172402_equipe_seo_guy.up,
    down: migration_20261112_172402_equipe_seo_guy.down,
    name: '20261112_172402_equipe_seo_guy',
  },
  {
    up: migration_20261112_173116_equipe_seo_paige.up,
    down: migration_20261112_173116_equipe_seo_paige.down,
    name: '20261112_173116_equipe_seo_paige',
  },
  {
    up: migration_20261112_175107_equipe_seo_georges.up,
    down: migration_20261112_175107_equipe_seo_georges.down,
    name: '20261112_175107_equipe_seo_georges',
  },
  {
    up: migration_20261112_181240_equipe_seo_robert.up,
    down: migration_20261112_181240_equipe_seo_robert.down,
    name: '20261112_181240_equipe_seo_robert',
  },
  {
    up: migration_20261112_181647_equipe_seo_linda.up,
    down: migration_20261112_181647_equipe_seo_linda.down,
    name: '20261112_181647_equipe_seo_linda',
  },
  {
    up: migration_20261113_075211_equipe_seo_cleo.up,
    down: migration_20261113_075211_equipe_seo_cleo.down,
    name: '20261113_075211_equipe_seo_cleo',
  },
  {
    up: migration_20261113_144311_api_en_panne.up,
    down: migration_20261113_144311_api_en_panne.down,
    name: '20261113_144311_api_en_panne',
  },
  {
    up: migration_20261114_090352_carnet_des_chefs.up,
    down: migration_20261114_090352_carnet_des_chefs.down,
    name: '20261114_090352_carnet_des_chefs',
  },
  {
    up: migration_20261114_095237_equipe_seo_progresse.up,
    down: migration_20261114_095237_equipe_seo_progresse.down,
    name: '20261114_095237_equipe_seo_progresse',
  },
  {
    up: migration_20261114_102341_feuille_de_route.up,
    down: migration_20261114_102341_feuille_de_route.down,
    name: '20261114_102341_feuille_de_route',
  },
  {
    up: migration_20261114_113201_feuille_de_route_complete.up,
    down: migration_20261114_113201_feuille_de_route_complete.down,
    name: '20261114_113201_feuille_de_route_complete',
  },
  {
    up: migration_20261115_091839_bureau_commercial_fiche_produit.up,
    down: migration_20261115_091839_bureau_commercial_fiche_produit.down,
    name: '20261115_091839_bureau_commercial_fiche_produit',
  },
  {
    up: migration_20261116_092416_suppression_recap_publicite.up,
    down: migration_20261116_092416_suppression_recap_publicite.down,
    name: '20261116_092416_suppression_recap_publicite',
  },
  {
    up: migration_20261116_105830_objectifs_atteints_fetes.up,
    down: migration_20261116_105830_objectifs_atteints_fetes.down,
    name: '20261116_105830_objectifs_atteints_fetes',
  },
  {
    up: migration_20261116_131157_rendez_vous_en_ligne.up,
    down: migration_20261116_131157_rendez_vous_en_ligne.down,
    name: '20261116_131157_rendez_vous_en_ligne',
  },
  {
    up: migration_20261116_132242_rendez_vous_lieux.up,
    down: migration_20261116_132242_rendez_vous_lieux.down,
    name: '20261116_132242_rendez_vous_lieux',
  },
  {
    up: migration_20261116_133328_rendez_vous_formulaire.up,
    down: migration_20261116_133328_rendez_vous_formulaire.down,
    name: '20261116_133328_rendez_vous_formulaire',
  },
  {
    up: migration_20261116_134704_rendez_vous_simplifie.up,
    down: migration_20261116_134704_rendez_vous_simplifie.down,
    name: '20261116_134704_rendez_vous_simplifie',
  },
  {
    up: migration_20261116_135347_rendez_vous_creneaux.up,
    down: migration_20261116_135347_rendez_vous_creneaux.down,
    name: '20261116_135347_rendez_vous_creneaux',
  },
  {
    up: migration_20261116_141008_comment_nous_a_connus.up,
    down: migration_20261116_141008_comment_nous_a_connus.down,
    name: '20261116_141008_comment_nous_a_connus',
  },
  {
    up: migration_20261116_164235_licence_modules_magasinier.up,
    down: migration_20261116_164235_licence_modules_magasinier.down,
    name: '20261116_164235_licence_modules_magasinier',
  },
  {
    up: migration_20261116_165633_retire_annual_plan.up,
    down: migration_20261116_165633_retire_annual_plan.down,
    name: '20261116_165633_retire_annual_plan',
  },
  {
    up: migration_20261117_161015_reponse_email_prospect.up,
    down: migration_20261117_161015_reponse_email_prospect.down,
    name: '20261117_161015_reponse_email_prospect',
  },
  {
    up: migration_20261117_172836_historique_annuel.up,
    down: migration_20261117_172836_historique_annuel.down,
    name: '20261117_172836_historique_annuel',
  },
  {
    up: migration_20261118_161041_tableau_articles.up,
    down: migration_20261118_161041_tableau_articles.down,
    name: '20261118_161041_tableau_articles',
  },
  {
    up: migration_20261118_164202_chiffres_articles.up,
    down: migration_20261118_164202_chiffres_articles.down,
    name: '20261118_164202_chiffres_articles',
  },
  {
    up: migration_20261118_170102_propositions_articles.up,
    down: migration_20261118_170102_propositions_articles.down,
    name: '20261118_170102_propositions_articles',
  },
  {
    up: migration_20261118_170941_regles_articles.up,
    down: migration_20261118_170941_regles_articles.down,
    name: '20261118_170941_regles_articles',
  },
  {
    up: migration_20261118_174731_redaction_articles.up,
    down: migration_20261118_174731_redaction_articles.down,
    name: '20261118_174731_redaction_articles',
  },
  {
    up: migration_20261118_175921_publication_articles.up,
    down: migration_20261118_175921_publication_articles.down,
    name: '20261118_175921_publication_articles',
  },
  {
    up: migration_20261118_180536_suivi_articles.up,
    down: migration_20261118_180536_suivi_articles.down,
    name: '20261118_180536_suivi_articles',
  },
  {
    up: migration_20261118_184055_fiches_metier.up,
    down: migration_20261118_184055_fiches_metier.down,
    name: '20261118_184055_fiches_metier',
  },
  {
    up: migration_20261119_070807_notes_seo_geo.up,
    down: migration_20261119_070807_notes_seo_geo.down,
    name: '20261119_070807_notes_seo_geo',
  },
  {
    up: migration_20261119_075552_comparateur_concurrents.up,
    down: migration_20261119_075552_comparateur_concurrents.down,
    name: '20261119_075552_comparateur_concurrents',
  },
  {
    up: migration_20261119_085321_requetes_suivies.up,
    down: migration_20261119_085321_requetes_suivies.down,
    name: '20261119_085321_requetes_suivies',
  },
  {
    up: migration_20261119_104627_visuel_article.up,
    down: migration_20261119_104627_visuel_article.down,
    name: '20261119_104627_visuel_article',
  },
  {
    up: migration_20261119_142633_note_v3.up,
    down: migration_20261119_142633_note_v3.down,
    name: '20261119_142633_note_v3',
  },
  {
    up: migration_20261120_070825_suivi_performance_articles.up,
    down: migration_20261120_070825_suivi_performance_articles.down,
    name: '20261120_070825_suivi_performance_articles',
  },
  {
    up: migration_20261120_110224_image_fiches_metier.up,
    down: migration_20261120_110224_image_fiches_metier.down,
    name: '20261120_110224_image_fiches_metier',
  },
  {
    up: migration_20261202_074535_utilisateurs_tim.up,
    down: migration_20261202_074535_utilisateurs_tim.down,
    name: '20261202_074535_utilisateurs_tim',
  },
  {
    up: migration_20261202_100639_designs_email.up,
    down: migration_20261202_100639_designs_email.down,
    name: '20261202_100639_designs_email',
  },
  {
    up: migration_20261202_112417_campagnes_par_lots.up,
    down: migration_20261202_112417_campagnes_par_lots.down,
    name: '20261202_112417_campagnes_par_lots',
  },
  {
    up: migration_20261214_143242_conversions_google_ads.up,
    down: migration_20261214_143242_conversions_google_ads.down,
    name: '20261214_143242_conversions_google_ads',
  },
  {
    up: migration_20261214_154514_nuances_degrade_kanban.up,
    down: migration_20261214_154514_nuances_degrade_kanban.down,
    name: '20261214_154514_nuances_degrade_kanban',
  },
  {
    up: migration_20261214_184836_previsionnels.up,
    down: migration_20261214_184836_previsionnels.down,
    name: '20261214_184836_previsionnels',
  },
  {
    up: migration_20261216_092244_relances_scenes.up,
    down: migration_20261216_092244_relances_scenes.down,
    name: '20261216_092244_relances_scenes',
  },
  {
    up: migration_20261216_141112_agences_facturees.up,
    down: migration_20261216_141112_agences_facturees.down,
    name: '20261216_141112_agences_facturees',
  },
  {
    up: migration_20261217_072324_openai_ads_conversions.up,
    down: migration_20261217_072324_openai_ads_conversions.down,
    name: '20261217_072324_openai_ads_conversions'
  },
];
