import * as Linking from 'expo-linking';
import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Extrapolation,
  FadeInDown,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';

import { resolveAssetUrl } from '@/api';
import { Chip, KeyboardAvoidingScreen, makeStyles, RemoteImage } from '@/components';
import { useTheme, type Theme } from '@/theme';

import { gamePosterSources, IMAGE_SIZES, imageSources } from '../media';
import { formatRating, toNameList, type Game } from '../services';
import { GameMediaGallery } from './GameMediaGallery';
import { ReleaseCountdown } from './ReleaseCountdown';

const CONTENT_MAX_WIDTH = 760;
const HERO_MAX_HEIGHT = 360;

/**
 * A page section that rises in after the header has settled, one after another by `step`.
 *
 * Driven by a shared value rather than a Reanimated `entering` layout animation: on Android
 * those never finished for sections that mounted below the visible part of the scroll view,
 * which stayed at opacity 0 (facts, media and tags were blank space).
 */
function Section({
  step,
  style,
  children,
}: {
  step: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    if (!reduceMotion) progress.set(withDelay(180 + step * 70, withTiming(1, { duration: 380 })));
  }, [progress, reduceMotion, step]);
  const animated = useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [{ translateY: (1 - progress.get()) * 16 }],
  }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

/**
 * The details page of one game: hero, cover, ratings, countdown, facts, media and tags.
 * `actions` sits under the header (list toggles, "Add to library"); `children` go last
 * (reviews).
 */
export function GameDetailsView({
  game,
  actions,
  children,
}: {
  game: Game;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const shared = makeStyles(theme);
  const styles = makeDetailStyles(theme);
  const { width } = useWindowDimensions();
  const reduceMotion = useReducedMotion();

  // Hero parallax: drifts up at half speed while scrolling and stretches when pulled
  // down (iOS bounce). Skipped when the system asks for reduced motion.
  const heroHeight = Math.min((Math.min(width, CONTENT_MAX_WIDTH) * 9) / 16, HERO_MAX_HEIGHT);
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y;
  });
  const heroStyle = useAnimatedStyle(() => {
    if (reduceMotion) return {};
    const y = scrollY.value;
    return {
      transform: [
        { translateY: y > 0 ? y * 0.5 : y / 2 },
        { scale: interpolate(y, [-heroHeight, 0], [2, 1], Extrapolation.CLAMP) },
      ],
      opacity: interpolate(y, [0, heroHeight], [1, 0.3], Extrapolation.CLAMP),
    };
  });

  // Covers are portrait: the hero uses the wide images and only falls back to the cover
  // (blurred) when none of them exists or loads.
  const storedCovers = [game.cover_image_url, game.image_url]
    .map((url) => resolveAssetUrl(url))
    .filter((url): url is string => !!url);
  const cover = storedCovers[0] ?? null;
  // A sharper IGDB size first (the cover is drawn at up to 3x density), then as stored.
  const coverSources = storedCovers.flatMap((url) => imageSources(url, [...IMAGE_SIZES.cover]));
  const heroSources = gamePosterSources(game).filter((url) => !storedCovers.includes(url));
  const hasHero = heroSources.length > 0 || !!cover;
  const userRating = formatRating(game.user_rating);
  const criticRating = formatRating(game.critic_rating);
  const platforms = toNameList(game.platforms);
  const modes = toNameList(game.gamemodes).filter((mode) => mode.toLowerCase() !== 'all');
  const editions = toNameList(game.editions);

  const facts: [string, string | null | undefined][] = [
    [t('Genre'), game.genre],
    [t('Category'), game.category],
    [t('Released'), game.release_date || (game.release_year ? String(game.release_year) : null)],
    [t('Developer'), game.developer_name],
    [t('Publisher'), game.publisher_name],
    [t('Hours played'), game.hoursplayed ? String(game.hoursplayed) : null],
  ];

  // Store links show as "Buy now" buttons in the release countdown once the game is out.
  const links: [string, string | null | undefined][] = [[t('Website'), game.website_url]];

  return (
    <KeyboardAvoidingScreen>
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        style={shared.screen}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        {hasHero ? (
          <View style={[styles.heroClip, { height: heroHeight }]}>
            <Animated.View style={[styles.heroLayer, heroStyle]}>
              <RemoteImage
                sources={heroSources}
                style={styles.heroImage}
                transition={300}
                showLoading
                fallback={
                  <RemoteImage
                    sources={coverSources}
                    style={styles.heroImage}
                    blurRadius={24}
                    fallback={<View style={[styles.heroImage, styles.heroEmpty]} />}
                  />
                }
              />
              {/* Keeps light images from washing out the cover's edge where they meet. */}
              <View style={styles.heroShade} pointerEvents="none" />
            </Animated.View>
          </View>
        ) : null}

        <View style={[shared.container, styles.header]}>
          <Animated.View
            entering={ZoomIn.delay(80).springify().damping(14)}
            style={[styles.coverShadow, hasHero ? styles.coverOverlap : null]}
          >
            <RemoteImage
              sources={coverSources}
              style={styles.cover}
              accessibilityLabel={game.title}
              fallback={
                <Text style={styles.coverInitial}>{game.title.charAt(0).toUpperCase() || '?'}</Text>
              }
            />
          </Animated.View>
          <Animated.View entering={FadeInDown.delay(120).duration(400)} style={styles.headerText}>
            <Text style={shared.heading} accessibilityRole="header">
              {game.title}
            </Text>
            <View style={shared.row}>
              {[
                userRating ? `★ ${userRating} ${t('users')}` : null,
                criticRating ? `★ ${criticRating} ${t('critics')}` : null,
                game.esrb ? game.esrb.toUpperCase() : null,
              ]
                .filter((label): label is string => !!label)
                .map((label, index) => (
                  <Badge key={label} index={index} styles={styles} label={label} />
                ))}
            </View>
          </Animated.View>
        </View>

        <View style={shared.container}>
          <Section step={0} style={styles.section}>
            {actions}
            <ReleaseCountdown game={game} />
          </Section>

          {game.description ? (
            <Section step={1}>
              <Text style={shared.body}>{game.description}</Text>
            </Section>
          ) : null}

          <Section step={2} style={styles.facts}>
            {facts
              .filter(([, value]) => value)
              .map(([label, value]) => (
                <View key={label} style={styles.fact}>
                  <Text style={shared.muted}>{label}</Text>
                  <Text style={styles.factValue}>{value}</Text>
                </View>
              ))}
          </Section>

          <Section step={3} style={styles.section}>
            <GameMediaGallery game={game} />
          </Section>

          <Section step={4} style={styles.section}>
            <TagSection title={t('Platforms')} tags={platforms} styles={shared} />
            <TagSection title={t('Game modes')} tags={modes} styles={shared} />
            <TagSection title={t('Editions')} tags={editions} styles={shared} />
          </Section>

          {links.some(([, url]) => url) ? (
            <>
              <Text style={shared.label}>{t('Links')}</Text>
              <View style={shared.row}>
                {links.map(([label, url]) =>
                  url ? (
                    <Chip
                      key={label}
                      label={label}
                      styles={shared}
                      onPress={() => void Linking.openURL(url)}
                    />
                  ) : null,
                )}
              </View>
            </>
          ) : null}

          {game.minimum_system_requirements ? (
            <>
              <Text style={shared.label}>{t('Minimum requirements')}</Text>
              <Text style={shared.body}>{game.minimum_system_requirements}</Text>
            </>
          ) : null}
          {game.recommended_system_requirements ? (
            <>
              <Text style={shared.label}>{t('Recommended requirements')}</Text>
              <Text style={shared.body}>{game.recommended_system_requirements}</Text>
            </>
          ) : null}

          {children}
        </View>
      </Animated.ScrollView>
    </KeyboardAvoidingScreen>
  );
}

function TagSection({
  title,
  tags,
  styles,
}: {
  title: string;
  tags: string[];
  styles: ReturnType<typeof makeStyles>;
}) {
  if (tags.length === 0) return null;
  return (
    <>
      <Text style={styles.label}>{title}</Text>
      <View style={styles.row}>
        {[...new Set(tags)].map((tag) => (
          <View key={tag} style={styles.chip}>
            <Text style={styles.chipText}>{tag}</Text>
          </View>
        ))}
      </View>
    </>
  );
}

function Badge({
  label,
  index,
  styles,
}: {
  label: string;
  index: number;
  styles: ReturnType<typeof makeDetailStyles>;
}) {
  return (
    <Animated.View
      entering={ZoomIn.delay(260 + index * 80)
        .springify()
        .damping(12)}
      style={styles.badge}
    >
      <Text style={styles.badgeText}>{label}</Text>
    </Animated.View>
  );
}

function makeDetailStyles({ colors, spacing, radius, typography }: Theme) {
  return StyleSheet.create({
    // Readable column on tablets / web; the hero is capped so it never fills the screen.
    content: {
      width: '100%',
      maxWidth: CONTENT_MAX_WIDTH,
      alignSelf: 'center',
      paddingBottom: spacing.xl,
    },
    // The clip stays put while the image inside moves; the header covers its bottom edge.
    heroClip: { width: '100%', overflow: 'hidden', backgroundColor: colors.surface },
    heroLayer: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
    heroImage: { width: '100%', height: '100%' },
    heroEmpty: { backgroundColor: colors.primarySoft },
    heroShade: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      height: '35%',
      backgroundColor: 'rgba(0,0,0,0.18)',
    },
    section: { gap: spacing.md },
    // Only the cover overlaps the hero; the title stays below it on the screen background
    // (it used to be pulled up over the image, where it was unreadable).
    header: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, paddingBottom: 0 },
    coverOverlap: { marginTop: -spacing.xxl * 2 },
    headerText: { flex: 1, minWidth: 0, gap: spacing.sm },
    // Android draws elevation from the view's background, so the wrapper needs one (without
    // it the shadow rendered as a stray rectangle outline around the rounded cover).
    coverShadow: {
      borderRadius: radius.md,
      backgroundColor: colors.surface,
      shadowColor: '#000',
      shadowOpacity: 0.25,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 4 },
      elevation: 6,
    },
    cover: {
      width: 96,
      height: 132,
      borderRadius: radius.md,
      borderWidth: 2,
      borderColor: colors.background,
      backgroundColor: colors.surface,
    },
    coverInitial: { ...typography.display, color: colors.muted },
    badge: {
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
      borderRadius: radius.pill,
      backgroundColor: colors.primarySoft,
    },
    badgeText: { ...typography.caption, fontWeight: '600', color: colors.primary },
    facts: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.md, marginTop: spacing.sm },
    fact: { width: '50%', paddingRight: spacing.sm, gap: 2 },
    factValue: { ...typography.label, color: colors.text },
  });
}
