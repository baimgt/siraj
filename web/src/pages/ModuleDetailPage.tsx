import React from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { SirajSession } from '../services/api';
import {
  AccountingModulePage,
  FaraidhModulePage,
  HalalModulePage,
  MuslimFinanceModulePage,
  ZakatModulePage,
} from './modules/EconomyModules';
import {
  HadithModulePage,
  IbadahModulePage,
  MasjidModulePage,
  MuhasabahModulePage,
} from './modules/IbadahKnowledgeModules';
import { KalenderModulePage } from './modules/KalenderModulePage';
import {
  FamilyModulePage,
  GreenIslamModulePage,
  ModerationModulePage,
  VolunteerModulePage,
} from './modules/CommunityModules';

interface Props {
  session: SirajSession | null;
  onRequireLogin: (returnTo: string) => void;
}

export const ModuleDetailPage: React.FC<Props> = ({ session, onRequireLogin }) => {
  const { toolKey } = useParams<{ toolKey: string }>();

  switch (toolKey) {
    case 'sedekah':
    case 'smart-sedekah':
      return <Navigate to="/sedekah" replace />;
    case 'wakaf':
    case 'smart-wakaf':
      return <Navigate to="/wakaf" replace />;
    case 'quran':
    case 'smart-quran':
      return <Navigate to="/quran" replace />;
    case 'ai':
    case 'siraj-ai':
      return <Navigate to="/ai" replace />;
    case 'tabayyun':
    case 'smart-tabayyun':
      return <Navigate to="/ai?mode=tabayyun" replace />;
    case 'akhlak':
    case 'smart-digital-akhlak':
      return <Navigate to="/ai?mode=akhlak" replace />;
    case 'zakat':
    case 'smart-zakat':
      return <ZakatModulePage session={session} onRequireLogin={onRequireLogin} />;
    case 'faraidh':
    case 'smart-faraidh':
      return <FaraidhModulePage session={session} onRequireLogin={onRequireLogin} />;
    case 'accounting':
    case 'smart-accounting':
      return <AccountingModulePage session={session} onRequireLogin={onRequireLogin} />;
    case 'halal':
    case 'smart-halal':
      return <HalalModulePage session={session} onRequireLogin={onRequireLogin} />;
    case 'finance':
    case 'smart-muslim-finance':
      return <MuslimFinanceModulePage session={session} onRequireLogin={onRequireLogin} />;
    case 'ibadah':
    case 'smart-ibadah':
      return <IbadahModulePage session={session} onRequireLogin={onRequireLogin} />;
    case 'hadith':
    case 'smart-hadith':
      return <HadithModulePage session={session} onRequireLogin={onRequireLogin} />;
    case 'masjid':
    case 'smart-masjid':
      return <MasjidModulePage session={session} onRequireLogin={onRequireLogin} />;
    case 'kalender':
    case 'smart-kalender':
      return <KalenderModulePage session={session} onRequireLogin={onRequireLogin} />;
    case 'muhasabah':
    case 'smart-muhasabah':
      return <MuhasabahModulePage session={session} onRequireLogin={onRequireLogin} />;
    case 'moderation':
    case 'smart-moderation':
      return <ModerationModulePage session={session} onRequireLogin={onRequireLogin} />;
    case 'green':
    case 'green-islam':
      return <GreenIslamModulePage session={session} onRequireLogin={onRequireLogin} />;
    case 'volunteer':
    case 'smart-volunteer':
      return <VolunteerModulePage session={session} onRequireLogin={onRequireLogin} />;
    case 'family':
    case 'smart-family':
      return <FamilyModulePage session={session} onRequireLogin={onRequireLogin} />;
    default:
      return <Navigate to="/modules" replace />;
  }
};
