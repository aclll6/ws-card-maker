import {
  createDefaultCardData,
  type StudioState,
  type WSCardData,
  type WSSetPreset,
} from '../types/card';

export const DEFAULT_PRESETS: WSSetPreset[] = [];

export const SAMPLE_CARDS: WSCardData[] = [];

export function createBlankCard(): WSCardData {
  return createDefaultCardData({
    id: 'card-initial',
    name: '',
    cardType: 'CH',
    color: 'blue',
    side: 'weiss',
    cardNumber: 'WS/W01-001',
    rarity: 'R',
    level: 0,
    cost: 0,
    power: 1500,
    soul: 1,
    trigger: 'none',
    traits: [],
    effectText: '',
    showFlavorText: false,
    flavorStyle: 'white',
    foilMode: 'none',
    deckCount: 1,
    copyright: '',
    illustrator: '',
  });
}

export function createInitialStudioState(): StudioState {
  const initialCard = createBlankCard();
  return {
    theme: 'light',
    cards: [initialCard],
    presets: [],
    decks: [],
    activeCardId: initialCard.id,
    activePresetId: '',
    activeDeckId: '',
  };
}
