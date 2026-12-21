import { useState } from 'react';
import type { ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import type { MobileMarkupNode } from '../api';

type Fields = Record<string, string | string[]>;
type Props = {
  content: MobileMarkupNode[];
  path: string;
  fontScale: number;
  translated: boolean;
  onNavigate: (path: string) => void;
  onOpenExternal: (url: string) => void;
  onSubmit: (action: string, method: string, fields: Fields) => Promise<void>;
};

type RenderContext = {
  fields: Fields;
  setField: (name: string, value: string | string[]) => void;
  submit: () => void;
  onNavigate: (path: string) => void;
  onOpenExternal: (url: string) => void;
  fontScale: number;
  translated: boolean;
  compact: boolean;
};

export function LegacyPage({ content, path, fontScale, translated, onNavigate, onOpenExternal, onSubmit }: Props) {
  const { width } = useWindowDimensions();
  const compact = width < 680;
  const centralAdminDashboard = path.split('?')[0] === '/admin';
  // The Central Admin landing page is intentionally limited to its brand, greeting, and four action buttons.
  const visibleContent = centralAdminDashboard
    ? content.slice(0, 1).map(removeDuplicateDashboardBrand).filter((node): node is MobileMarkupNode => node !== null)
    : content;
  return (
    <ScrollView contentContainerStyle={[styles.content, compact && styles.contentCompact, centralAdminDashboard && styles.adminDashboardContent]} keyboardShouldPersistTaps="handled">
      {visibleContent.map((node, index) => (
        <PageNode
          key={`${path}-${index}`}
          node={node}
          fontScale={fontScale}
          onNavigate={onNavigate}
          onOpenExternal={onOpenExternal}
          onSubmit={onSubmit}
          translated={translated}
          compact={compact}
        />
      ))}
    </ScrollView>
  );
}

function removeDuplicateDashboardBrand(node: MobileMarkupNode): MobileMarkupNode | null {
  if (typeof node === 'string') return node;
  const classes = new Set((node.attrs.class || '').split(/\\s+/).filter(Boolean));
  if (classes.has('dashboard-brand')) return null;
  return { ...node, children: node.children.map(removeDuplicateDashboardBrand).filter((child): child is MobileMarkupNode => child !== null) };
}

function PageNode({
  node,
  fontScale,
  onNavigate,
  onOpenExternal,
  onSubmit,
  translated,
  compact,
}: {
  node: MobileMarkupNode;
  fontScale: number;
  onNavigate: Props['onNavigate'];
  onOpenExternal: Props['onOpenExternal'];
  onSubmit: Props['onSubmit'];
  translated: boolean;
  compact: boolean;
}) {
  return (
    <RenderNode
      context={{
        fields: {},
        setField: () => undefined,
        submit: () => undefined,
        onNavigate,
        onOpenExternal,
        fontScale,
        translated,
        compact,
      }}
      node={node}
      onSubmit={onSubmit}
    />
  );
}

function RenderNode({
  node,
  context,
  onSubmit,
}: {
  node: MobileMarkupNode;
  context: RenderContext;
  onSubmit: Props['onSubmit'];
}) {
  if (typeof node === 'string') {
    return (
      <Text style={[styles.body, { fontSize: 14 * context.fontScale }]}>
        {removeEmoji(translateText(node, context.translated))}
      </Text>
    );
  }
  const { tag, attrs, children } = node;
  const classes = new Set((attrs.class || '').split(/\s+/).filter(Boolean));
  const childNodes = children.map((child, index) => (
    <RenderNode
      context={context}
      key={`${tag}-${index}`}
      node={child}
      onSubmit={onSubmit}
    />
  ));
  if (tag === 'form') {
    return (
      <MobileForm attrs={attrs} context={context} onSubmit={onSubmit}>
        {children}
      </MobileForm>
    );
  }
  if (tag === 'input' || tag === 'textarea') {
    return <FieldInput attrs={attrs} context={context} multiline={tag === 'textarea'} />;
  }
  if (tag === 'select') {
    return (
      <SelectInput attrs={attrs} context={context}>
        {children}
      </SelectInput>
    );
  }
  if (tag === 'button') {
    if ((attrs.type || 'submit').toLowerCase() === 'button') {
      return (
        <Text style={[styles.muted, { fontSize: 13 * context.fontScale }]}>
          {translateText(children.map((child) => flattenText(child)).join(''), context.translated)}
        </Text>
      );
    }
    return (
      <Pressable onPress={context.submit} style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        <Text style={[styles.buttonText, { fontSize: 13 * context.fontScale }]}>
          {translateText(children.map((child) => flattenText(child)).join('').trim() || 'Submit', context.translated)}
        </Text>
      </Pressable>
    );
  }
  if (tag === 'a') {
    const href = attrs.href || '';
    const activate = () => {
      if (href.startsWith('/') && !href.startsWith('//')) context.onNavigate(href);
      else if (href.startsWith('https://')) context.onOpenExternal(href);
    };
    if (classes.has('dashboard-action-card') || classes.has('button') || classes.has('recommended-seva-card')) {
      return (
        <Pressable onPress={activate} style={({ pressed }) => [
          styles.linkCard,
          (classes.has('dashboard-action-card') || classes.has('button')) && styles.actionCard,
          classes.has('dashboard-action-card') && styles.dashboardActionCard,
          pressed && styles.pressed,
        ]}>
          {childNodes}
        </Pressable>
      );
    }
    return (
      <Text onPress={activate} style={[styles.link, { fontSize: 14 * context.fontScale }]}>
        {translateText(children.map((child) => flattenText(child)).join(''), context.translated)}
      </Text>
    );
  }
  if (['h1', 'h2', 'h3', 'h4'].includes(tag)) {
    return (
      <Text style={[
        tag === 'h1' ? styles.heading : styles.subheading,
        tag === 'h2' && styles.sectionHeading,
        context.compact && tag === 'h1' && styles.headingCompact,
        context.compact && tag === 'h2' && styles.subheadingCompact,
        { fontSize: (tag === 'h1' ? (context.compact ? 24 : 30) : tag === 'h2' ? (context.compact ? 19 : 21) : 16) * context.fontScale },
      ]}>
        {childNodes}
      </Text>
    );
  }
  if (tag === 'li') {
    return <View style={styles.listItemText}><Text style={[styles.body, { fontSize: 14 * context.fontScale }]}>•  {childNodes}</Text></View>;
  }
  if (['p', 'span', 'strong', 'em', 'small', 'code'].includes(tag)) {
    return (
      <Text style={[
        tag === 'small' || classes.has('muted') ? styles.muted : styles.body,
        tag === 'strong' && styles.strong,
        tag === 'em' && styles.emphasis,
        classes.has('eyebrow') && styles.eyebrow,
        classes.has('dashboard-brand-mark') && styles.dashboardBrandMark,
        classes.has('dashboard-brand-title') && styles.dashboardBrandTitle,
        classes.has('dashboard-action-icon') && styles.dashboardActionIcon,
        classes.has('dashboard-action-label') && styles.dashboardActionLabel,
        classes.has('dashboard-action-arrow') && styles.dashboardActionArrow,
        classes.has('dashboard-greeting-kicker') && styles.dashboardGreetingKicker,
        classes.has('dashboard-blessing') && styles.dashboardBlessing,
        classes.has('stat') && styles.stat,
        classes.has('small') && styles.smallText,
        { fontSize: (tag === 'small' ? 12 : classes.has('stat') ? (context.compact ? 26 : 32) : 14) * context.fontScale },
      ]}>
        {childNodes}
      </Text>
    );
  }
  if (classes.has('stat') || classes.has('eyebrow') || classes.has('small')) {
    return <Text style={[
      classes.has('stat') ? styles.stat : classes.has('eyebrow') ? styles.eyebrow : styles.smallText,
      { fontSize: (classes.has('stat') ? (context.compact ? 26 : 32) : 11) * context.fontScale },
    ]}>{childNodes}</Text>;
  }
  if (tag === 'label') {
    return <View style={styles.label}>{childNodes}</View>;
  }
  if (tag === 'br' || tag === 'hr') return <View style={styles.divider} />;
  if (tag === 'table') {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator style={styles.tableScroll}>
        <View style={styles.dataTable}>{childNodes}</View>
      </ScrollView>
    );
  }
  if (tag === 'thead' || tag === 'tbody' || tag === 'tfoot') {
    return <View>{childNodes}</View>;
  }
  if (tag === 'tr') {
    return <View style={styles.tableRow}>{childNodes}</View>;
  }
  if (tag === 'th') {
    return (
      <View style={[styles.tableCell, styles.tableHeaderCell]}>
        <Text style={[styles.tableHeaderText, { fontSize: 12 * context.fontScale }]}>
          {children.map((child) => flattenText(child)).join('').trim()}
        </Text>
      </View>
    );
  }
  if (tag === 'td') {
    return <View style={styles.tableCell}>{childNodes}</View>;
  }
  if (tag === 'option') return null;

  if (tag === 'ul' || tag === 'ol') return <View style={styles.list}>{childNodes}</View>;

  const isCard = classes.has('card') || classes.has('panel') ||
    classes.has('stat-card') || classes.has('section-card');
  const isDashboard = classes.has('admin-mobile-dashboard');
  const isGrid = classes.has('grid') || classes.has('dashboard-action-grid') ||
    classes.has('recommended-seva-grid') || classes.has('admin-overview-grid') ||
    classes.has('admin-management-buttons') || classes.has('dashboard-actions');
  if (classes.has('admin-activity-list')) {
    return <ExpandableSection compact={context.compact} itemCount={children.length}>{childNodes}</ExpandableSection>;
  }

  return (
    <View style={[
      styles.section,
      isDashboard && styles.adminDashboard,
      isCard && styles.card,
      context.compact && isCard && styles.cardCompact,
      context.compact && styles.compactSection,
      isGrid && styles.grid,
      classes.has('dashboard-welcome-strip') && styles.welcomeStrip,
      classes.has('dashboard-brand') && styles.dashboardBrand,
      classes.has('dashboard-greeting') && styles.dashboardGreeting,
      classes.has('dashboard-actions') && styles.dashboardActions,
      context.compact && classes.has('dashboard-welcome-strip') && styles.welcomeStripCompact,
      classes.has('section-heading-row') && styles.sectionHeadingRow,
      classes.has('admin-upcoming-item') && styles.listItem,
      classes.has('admin-activity-item') && styles.listItem,
      classes.has('empty-state') && styles.emptyState,
      classes.has('dashboard-quick-actions') && styles.quickActions,
      classes.has('dashboard-stat-grid') && styles.statGrid,
      context.compact && isGrid && styles.gridCompact,
    ]}>
      {isGrid
        ? children.map((child, index) => (
            <View key={`grid-cell-${index}`} style={[styles.gridCell, context.compact && styles.gridCellCompact]}>
              <RenderNode context={context} node={child} onSubmit={onSubmit} />
            </View>
          ))
        : childNodes}
    </View>
  );
}

function ExpandableSection({
  children,
  compact,
  itemCount,
}: {
  children: ReactNode[];
  compact: boolean;
  itemCount: number;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <View style={styles.expandableSection}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((current) => !current)}
        style={styles.expandableTrigger}
      >
        <Text style={styles.expandableTriggerText}>
          {expanded ? 'Hide recent activity' : `Read recent activity · ${itemCount} updates`}
        </Text>
        <Text style={styles.expandableChevron}>{expanded ? '⌃' : '⌄'}</Text>
      </Pressable>
      {expanded ? (
        <View style={[styles.expandableContent, compact && styles.expandableContentCompact]}>
          {children}
        </View>
      ) : null}
    </View>
  );
}

function MobileForm({
  attrs,
  children,
  context: parentContext,
  onSubmit,
}: {
  attrs: Record<string, string>;
  children: MobileMarkupNode[];
  context: RenderContext;
  onSubmit: Props['onSubmit'];
}) {
  const [fields, setFields] = useState<Fields>(() => initialFormFields(children));
  const context: RenderContext = {
    fields,
    setField: (name, value) => setFields((current) => ({ ...current, [name]: value })),
    submit: () => {
      void onSubmit(attrs.action || '', attrs.method || 'get', fields);
    },
    onNavigate: parentContext.onNavigate,
    onOpenExternal: parentContext.onOpenExternal,
    fontScale: parentContext.fontScale,
    translated: parentContext.translated,
    compact: parentContext.compact,
  };
  return (
    <View style={styles.form}>
      {children.map((child, index) => (
        <RenderNode context={context} key={`form-${index}`} node={child} onSubmit={onSubmit} />
      ))}
    </View>
  );
}

function initialFormFields(nodes: MobileMarkupNode[]): Fields {
  const fields: Fields = {};
  const visit = (node: MobileMarkupNode) => {
    if (typeof node === 'string') return;
    const { tag, attrs, children } = node;
    const name = attrs.name;
    const type = (attrs.type || 'text').toLowerCase();
    if (tag === 'input' && name && type !== 'hidden') {
      if (type === 'checkbox' || type === 'radio') {
        if (attrs.checked !== undefined) {
          const current = fields[name];
          const selected = Array.isArray(current) ? current : current ? [current] : [];
          fields[name] = [...selected, attrs.value || 'on'];
        }
      } else if (attrs.value !== undefined) {
        fields[name] = attrs.value;
      }
    } else if (tag === 'select' && name) {
      const options = children.filter(
        (child): child is Exclude<MobileMarkupNode, string> =>
          typeof child !== 'string' && child.tag === 'option',
      );
      const selected = options.find((option) => option.attrs.selected !== undefined) || options[0];
      if (selected) fields[name] = selected.attrs.value || selected.children.map(flattenText).join('');
    } else if (tag === 'textarea' && name) {
      fields[name] = children.map(flattenText).join('');
    }
    for (const child of children) visit(child);
  };
  for (const node of nodes) visit(node);
  return fields;
}

function FieldInput({
  attrs,
  context,
  multiline,
}: {
  attrs: Record<string, string>;
  context: RenderContext;
  multiline: boolean;
}) {
  const name = attrs.name;
  if (!name) return null;
  const type = (attrs.type || (multiline ? 'text' : 'text')).toLowerCase();
  const value = typeof context.fields[name] === 'string' ? context.fields[name] as string : '';
  if (type === 'hidden') return null;
  if (type === 'checkbox' || type === 'radio') {
    const stored = context.fields[name];
    const checkedValues = Array.isArray(stored) ? stored : typeof stored === 'string' ? [stored] : [];
    const choice = attrs.value || 'on';
    const checked = checkedValues.includes(choice) || (!checkedValues.length && attrs.checked !== undefined);
    return (
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        onPress={() => {
          if (type === 'radio') context.setField(name, choice);
          else context.setField(name, checked ? checkedValues.filter((item) => item !== choice) : [...checkedValues, choice]);
        }}
        style={styles.choice}
      >
        <Text style={[styles.body, { fontSize: 14 * context.fontScale }]}>
          {checked ? '☑' : '☐'} {translateText(attrs.placeholder || choice, context.translated)}
        </Text>
      </Pressable>
    );
  }
  return (
    <TextInput
      autoCapitalize="none"
      keyboardType={type === 'number' ? 'decimal-pad' : type === 'date' || type === 'time' ? 'default' : 'default'}
      multiline={multiline}
      onChangeText={(text) => context.setField(name, text)}
      placeholder={attrs.placeholder || name.replace(/_/g, ' ')}
      placeholderTextColor="#9fa8bd"
      secureTextEntry={type === 'password'}
      style={[styles.input, { fontSize: 15 * context.fontScale }, multiline && styles.multiline]}
      value={value}
    />
  );
}

function SelectInput({
  attrs,
  children,
  context,
}: {
  attrs: Record<string, string>;
  children: MobileMarkupNode[];
  context: RenderContext;
}) {
  if (!attrs.name) return null;
  const options = children.filter(
    (child): child is Exclude<MobileMarkupNode, string> =>
      typeof child !== 'string' && child.tag === 'option',
  );
  const current = context.fields[attrs.name];
  return (
    <View style={styles.options}>
      {options.map((option, index) => {
        const value = option.attrs.value || option.children.map(flattenText).join('');
        const selected = current === value || (!current && option.attrs.selected !== undefined);
        return (
          <Pressable
            key={`${value}-${index}`}
            onPress={() => context.setField(attrs.name as string, value)}
            style={[styles.choice, selected && styles.selectedChoice]}
          >
            <Text style={[styles.body, { fontSize: 14 * context.fontScale }]}>
              {translateText(option.children.map((child) => flattenText(child)).join(''), context.translated)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function flattenText(node: MobileMarkupNode): string {
  if (typeof node === 'string') return removeEmoji(node);
  return node.children.map(flattenText).join('');
}

function removeEmoji(value: string): string {
  return value.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '').replace(/\s{2,}/g, ' ').trim();
}

const punjabi = new Map([
  ['Dashboard', 'ਡੈਸ਼ਬੋਰਡ'],
  ['Manage Seva', 'ਸੇਵਾ ਪ੍ਰਬੰਧਨ'],
  ['Manage Paath', 'ਪਾਠ ਪ੍ਰਬੰਧਨ'],
  ['Manage Pantry', 'ਪੈਂਟਰੀ ਪ੍ਰਬੰਧਨ'],
  ['Manage Events', 'ਸਮਾਗਮ ਪ੍ਰਬੰਧਨ'],
  ['Activity Log', 'ਗਤੀਵਿਧੀ ਲੌਗ'],
  ['My Calendar', 'ਮੇਰਾ ਕੈਲੰਡਰ'],
  ['Community Impact', "ਭਾਈਚਾਰੇ 'ਤੇ ਪ੍ਰਭਾਵ"],
  ['Login', 'ਲਾਗ ਇਨ'],
  ['Register', 'ਰਜਿਸਟਰ ਕਰੋ'],
  ['Create Account', 'ਖਾਤਾ ਬਣਾਓ'],
  ['Seva Opportunities', 'ਸੇਵਾ ਦੇ ਮੌਕੇ'],
  ['Seva', 'ਸੇਵਾ'],
  ['Paath', 'ਪਾਠ'],
  ['Pantry', 'ਪੈਂਟਰੀ'],
  ['Events', 'ਸਮਾਗਮ'],
  ['Profile', 'ਪ੍ਰੋਫ਼ਾਈਲ'],
  ['Notifications', 'ਸੂਚਨਾਵਾਂ'],
  ['Search', 'ਖੋਜੋ'],
  ['Submit', 'ਜਮ੍ਹਾਂ ਕਰੋ'],
  ['Save', 'ਸੇਵ ਕਰੋ'],
  ['Cancel', 'ਰੱਦ ਕਰੋ'],
  ['Close', 'ਬੰਦ ਕਰੋ'],
  ['Delete', 'ਮਿਟਾਓ'],
  ['Date', 'ਤਾਰੀਖ'],
  ['Time', 'ਸਮਾਂ'],
  ['Location', 'ਸਥਾਨ'],
  ['Status', 'ਸਥਿਤੀ'],
]);

function translateText(value: string, translated: boolean) {
  return translated ? punjabi.get(value) || value : value;
}

const styles = StyleSheet.create({
  content: {
    width: '100%',
    maxWidth: 1180,
    alignSelf: 'center',
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 48,
  },
  contentCompact: {
    paddingHorizontal: 15,
    paddingTop: 0,
    paddingBottom: 24,
  },
  adminDashboardContent: {
    paddingBottom: 0,
  },
  section: {
    marginBottom: 7,
    minWidth: 0,
    width: '100%',
  },
  expandableSection: {
    marginTop: 5,
  },
  expandableTrigger: {
    minHeight: 43,
    borderRadius: 11,
    paddingHorizontal: 13,
    paddingVertical: 10,
    backgroundColor: 'rgba(215,168,62,0.09)',
    borderWidth: 1,
    borderColor: 'rgba(215,168,62,0.28)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  expandableTriggerText: {
    color: '#ffe7a1',
    fontSize: 13,
    fontWeight: '800',
  },
  expandableChevron: {
    color: '#ffe7a1',
    fontSize: 20,
    fontWeight: '700',
    marginLeft: 10,
  },
  expandableContent: {
    paddingTop: 8,
  },
  expandableContentCompact: {
    paddingTop: 5,
  },
  adminDashboard: {
    paddingTop: 8,
    paddingHorizontal: 0,
    paddingBottom: 30,
    minHeight: '100%',
    backgroundColor: 'transparent',
  },
  dashboardBrand: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 6,
    paddingBottom: 18,
    backgroundColor: 'transparent',
  },
  dashboardBrandTitle: {
    color: '#f5c66b',
    fontSize: 29,
    fontWeight: '800',
    letterSpacing: 0.3,
    textAlign: 'center',
    marginTop: 2,
    marginBottom: 0,
  },
  dashboardBrandMark: {
    color: '#f7d27f',
    fontSize: 62,
    lineHeight: 70,
    fontWeight: '700',
    textAlign: 'center',
    textShadowColor: 'rgba(239,187,82,0.5)',
    textShadowRadius: 15,
  },
  dashboardGreeting: {
    paddingHorizontal: 4,
    paddingTop: 7,
    paddingBottom: 17,
    backgroundColor: 'transparent',
  },
  dashboardGreetingKicker: {
    color: '#f4c86b',
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 3,
  },
  dashboardBlessing: {
    color: '#f2c96e',
    fontSize: 14,
    fontWeight: '600',
    marginTop: 7,
  },
  dashboardActions: {
    flexDirection: 'column',
    gap: 8,
    paddingBottom: 22,
    backgroundColor: 'transparent',
  },
  dashboardActionCard: {
    minHeight: 80,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 19,
    backgroundColor: 'rgba(9,22,43,0.68)',
    borderColor: 'rgba(238,205,137,0.54)',
    borderWidth: 1.3,
    shadowColor: '#e9bd68',
    shadowOpacity: 0.12,
    shadowRadius: 13,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  dashboardActionIcon: {
    color: '#f7d27f',
    backgroundColor: 'rgba(215,168,62,0.16)',
    overflow: 'hidden',
    borderRadius: 15,
    paddingHorizontal: 13,
    paddingVertical: 8,
    fontSize: 31,
    lineHeight: 43,
    marginRight: 15,
    minWidth: 56,
    textAlign: 'center',
  },
  dashboardActionLabel: {
    color: '#f8f7f3',
    fontSize: 16,
    fontWeight: '700',
    flex: 1,
  },
  dashboardActionArrow: {
    color: '#f6cc74',
    fontSize: 31,
    paddingHorizontal: 5,
  },
  card: {
    backgroundColor: 'rgba(13,27,51,0.48)',
    borderColor: 'rgba(238,205,137,0.34)',
    borderWidth: 1,
    borderRadius: 18,
    marginBottom: 13,
    padding: 18,
    shadowColor: '#000000',
    shadowOpacity: 0.28,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'stretch',
    columnGap: 12,
    rowGap: 12,
  },
  gridCell: {
    flexGrow: 1,
    flexBasis: 260,
    minWidth: 0,
    maxWidth: '100%',
  },
  gridCompact: {
    flexDirection: 'column',
    gap: 9,
  },
  gridCellCompact: {
    flexBasis: 'auto',
    flexGrow: 0,
    width: '100%',
  },
  compactSection: {
    minWidth: 0,
    maxWidth: '100%',
  },
  cardCompact: {
    padding: 13,
    borderRadius: 14,
    marginBottom: 10,
  },
  welcomeStripCompact: {
    padding: 15,
    borderRadius: 15,
    gap: 10,
  },
  headingCompact: {
    lineHeight: 30,
    letterSpacing: -0.35,
  },
  subheadingCompact: {
    lineHeight: 23,
  },
  statGrid: {
    marginTop: 14,
    marginBottom: 18,
  },
  welcomeStrip: {
    flexDirection: 'column',
    alignItems: 'stretch',
    justifyContent: 'center',
    gap: 14,
    backgroundColor: 'rgba(215,168,62,0.09)',
    borderColor: 'rgba(215,168,62,0.30)',
    borderWidth: 1,
    borderRadius: 20,
    padding: 22,
    marginBottom: 18,
  },
  quickActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
    marginVertical: 10,
  },
  actionCard: {
    backgroundColor: 'rgba(12,27,51,0.52)',
    borderColor: 'rgba(238,205,137,0.48)',
    borderWidth: 1,
    borderRadius: 15,
    padding: 16,
    marginBottom: 10,
    minWidth: 0,
  },
  linkCard: {
    alignSelf: 'stretch',
    marginBottom: 10,
  },
  statCard: {
    borderColor: 'rgba(215,168,62,0.25)',
    backgroundColor: 'rgba(215,168,62,0.07)',
  },
  sectionHeadingRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
  },
  list: {
    marginVertical: 6,
    paddingLeft: 8,
  },
  listItemText: {
    paddingVertical: 3,
  },
  listItem: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(190,204,229,0.12)',
    paddingVertical: 12,
  },
  emptyState: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(215,168,62,0.34)',
    borderRadius: 16,
    padding: 22,
    backgroundColor: 'rgba(13,23,44,0.55)',
  },
  form: {
    backgroundColor: 'rgba(13,27,51,0.52)',
    borderColor: 'rgba(238,205,137,0.34)',
    borderWidth: 1,
    borderRadius: 15,
    marginBottom: 14,
    padding: 14,
  },
  heading: {
    color: '#ffffff',
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.7,
    marginBottom: 8,
    lineHeight: 37,
  },
  subheading: {
    color: '#f8e7b4',
    fontSize: 18,
    fontWeight: '800',
    color: '#f3d58b',
    marginBottom: 8,
    lineHeight: 25,
  },
  sectionHeading: {
    marginTop: 4,
  },
  eyebrow: {
    color: '#d8b65e',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.7,
    marginBottom: 5,
  },
  stat: {
    color: '#ffe7a1',
    fontSize: 32,
    fontWeight: '800',
    lineHeight: 40,
    marginTop: 5,
  },
  smallText: {
    color: '#9eabc4',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  strong: {
    fontWeight: '800',
    color: '#ffffff',
  },
  emphasis: {
    fontStyle: 'italic',
    color: '#f4e6bf',
  },
  body: {
    color: '#e2e8f0',
    fontSize: 14,
    lineHeight: 21,
    marginBottom: 5,
  },
  muted: {
    color: '#aeb8cc',
    fontSize: 13,
    lineHeight: 20,
  },
  link: {
    color: '#ffe7a1',
    fontSize: 14,
    fontWeight: '800',
    paddingVertical: 5,
  },
  label: {
    marginTop: 9,
    marginBottom: 4,
  },
  input: {
    backgroundColor: 'rgba(9,22,43,0.56)',
    borderColor: 'rgba(238,205,137,0.42)',
    borderWidth: 1,
    borderRadius: 11,
    color: '#f8fafc',
    fontSize: 15,
    minHeight: 45,
    marginTop: 4,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  multiline: {
    minHeight: 96,
    textAlignVertical: 'top',
  },
  button: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(215,168,62,0.92)',
    borderColor: 'rgba(255,231,161,0.68)',
    borderWidth: 1,
    borderRadius: 10,
    justifyContent: 'center',
    marginTop: 9,
    minHeight: 40,
    paddingHorizontal: 14,
  },
  buttonText: {
    color: '#111827',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  pressed: {
    opacity: 0.75,
  },
  options: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginVertical: 5,
  },
  choice: {
    backgroundColor: 'rgba(31,47,75,0.62)',
    borderColor: 'rgba(226,235,255,0.24)',
    borderWidth: 1,
    borderRadius: 9,
    marginRight: 7,
    marginBottom: 7,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  selectedChoice: {
    backgroundColor: 'rgba(215,168,62,0.2)',
    borderColor: '#d7a83e',
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.1)',
    marginVertical: 10,
  },
  tableScroll: {
    width: '100%',
    marginVertical: 8,
  },
  dataTable: {
    minWidth: 900,
    borderWidth: 1,
    borderColor: 'rgba(215,168,62,0.42)',
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: 'rgba(10,20,39,0.58)',
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(226,235,255,0.22)',
    minHeight: 58,
  },
  tableCell: {
    width: 128,
    minHeight: 58,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRightWidth: 1,
    borderRightColor: 'rgba(226,235,255,0.2)',
  },
  tableHeaderCell: {
    backgroundColor: 'rgba(215,168,62,0.22)',
    borderBottomWidth: 2,
    borderBottomColor: 'rgba(215,168,62,0.72)',
  },
  tableHeaderText: {
    color: '#f3d58b',
    fontWeight: '800',
    letterSpacing: 0.35,
  },
});
