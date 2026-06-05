import * as Font from 'expo-font';
import { useEffect, useState } from 'react';

export function useCustomFonts() {
  const [fontsLoaded, setFontsLoaded] = useState(false);

  useEffect(() => {
    async function loadFonts() {
      try {
        await Font.loadAsync({
          'DepartureMono-Regular': require('../assets/fonts/DepartureMono-Regular.otf'),
          'SpaceGrotesk-Bold': require('../assets/fonts/SpaceGrotesk-Bold.ttf'),
          'SpaceGrotesk-Light': require('../assets/fonts/SpaceGrotesk-Light.ttf'),
          'SpaceGrotesk-Medium': require('../assets/fonts/SpaceGrotesk-Medium.ttf'),
          'SpaceGrotesk-Regular': require('../assets/fonts/SpaceGrotesk-Regular.ttf'),
          'SpaceGrotesk-SemiBold': require('../assets/fonts/SpaceGrotesk-SemiBold.ttf'),
          'SpaceMono-Bold': require('../assets/fonts/SpaceMono-Bold.ttf'),
          'SpaceMono-BoldItalic': require('../assets/fonts/SpaceMono-BoldItalic.ttf'),
          'SpaceMono-Italic': require('../assets/fonts/SpaceMono-Italic.ttf'),
          'SpaceMono-Regular': require('../assets/fonts/SpaceMono-Regular.ttf'),
        });
        setFontsLoaded(true);
        console.log('✅ Fonts loaded');
      } catch (error) {
        console.error('❌ Font loading error:', error);
        setFontsLoaded(true); // Tetap lanjut meskipun error
      }
    }

    loadFonts();
  }, []);

  return fontsLoaded;
}