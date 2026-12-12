import { StyleSheet, View } from 'react-native';

import { AppText, Card, theme } from '../../../design-system';
import type { TravelTerms } from '../scenario2-model';

type Block =
  | { kind: 'title'; text: string }
  | { kind: 'heading'; text: string }
  | { kind: 'clause'; lead: string; text: string }
  | { kind: 'bullet'; lead: string; text: string; depth: number }
  | { kind: 'numbered'; number: string; text: string }
  | { kind: 'statement'; text: string }
  | { kind: 'paragraph'; lead: string; text: string };

// Splits "Lead: rest" or "Lead. rest" into a bold lead, only when the lead is short enough to be a label.
function splitLead(line: string, separator: ':' | '.') {
  const index = line.indexOf(separator + ' ');
  if (index > 0 && index < 90) return { lead: line.slice(0, index + 1), text: line.slice(index + 2) };
  if (line.endsWith(separator) && line.length < 140) return { lead: line, text: '' };
  return { lead: '', text: line };
}

/** Turns the server's plain-text terms into readable blocks without changing a single word. */
export function parseTerms(text: string): Block[] {
  const blocks: Block[] = [];
  const lines = text.split(/\r?\n/);
  lines.forEach((raw, index) => {
    const line = raw.trimEnd();
    if (!line.trim()) return;
    const trimmed = line.trim();
    if (index === 0) return blocks.push({ kind: 'title', text: trimmed });
    if (/^ARTICLE \d+\./.test(trimmed) || trimmed === 'ELECTRONIC ACCEPTANCE') return blocks.push({ kind: 'heading', text: trimmed });
    if (trimmed.startsWith('☐')) return blocks.push({ kind: 'statement', text: trimmed.replace(/^☐\s*/, '') });
    const clause = trimmed.match(/^(\d+\.\d+\.)\s+(.*)$/);
    if (clause) {
      const { lead, text: rest } = splitLead(clause[2], '.');
      return blocks.push({ kind: 'clause', lead: clause[1] + ' ' + lead, text: rest });
    }
    const bullet = line.match(/^(\s*)\*\s+(.*)$/);
    if (bullet) {
      const { lead, text: rest } = splitLead(bullet[2], ':');
      return blocks.push({ kind: 'bullet', lead, text: rest, depth: bullet[1].length ? 1 : 0 });
    }
    const numbered = trimmed.match(/^(\d+)\.\s+(.*)$/);
    if (numbered) return blocks.push({ kind: 'numbered', number: numbered[1] + '.', text: numbered[2] });
    const { lead, text: rest } = splitLead(trimmed, ':');
    blocks.push({ kind: 'paragraph', lead, text: rest });
  });
  return blocks;
}

function Rich({ lead, text }: { lead: string; text: string }) {
  return (
    <AppText style={styles.body}>
      {lead ? <AppText style={[styles.body, styles.bold]}>{lead}</AppText> : null}
      {lead && text ? ' ' : ''}
      {text}
    </AppText>
  );
}

export function TermsDocumentView({ terms }: { terms: TravelTerms }) {
  const blocks = parseTerms(terms.text);
  return (
    <View style={styles.document} testID="terms-document">
      {blocks.map((block, index) => {
        const key = index + block.kind;
        switch (block.kind) {
          case 'title':
            return <AppText key={key} variant="title" accessibilityRole="header">{block.text}</AppText>;
          case 'heading':
            return <AppText key={key} variant="subtitle" accessibilityRole="header" style={styles.heading}>{block.text}</AppText>;
          case 'clause':
            return <Rich key={key} lead={block.lead} text={block.text} />;
          case 'bullet':
            return (
              <View key={key} style={[styles.item, block.depth ? styles.nested : null]}>
                <AppText style={styles.body} aria-hidden>{block.depth ? '–' : '•'}</AppText>
                <View style={styles.flex}><Rich lead={block.lead} text={block.text} /></View>
              </View>
            );
          case 'numbered':
            return (
              <View key={key} style={styles.item}>
                <AppText style={[styles.body, styles.bold]}>{block.number}</AppText>
                <View style={styles.flex}><Rich {...{ lead: '', text: block.text }} /></View>
              </View>
            );
          case 'statement':
            return (
              <Card key={key} tone="soft">
                <AppText variant="small" tone="muted">Acceptance statement in the source draft</AppText>
                <AppText style={styles.body}>{block.text}</AppText>
              </Card>
            );
          default:
            return <Rich key={key} lead={block.lead} text={block.text} />;
        }
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  document: { gap: theme.spacing.md },
  heading: { marginTop: theme.spacing.lg },
  body: { lineHeight: 22 },
  bold: { fontWeight: '700' },
  item: { flexDirection: 'row', gap: theme.spacing.sm, paddingRight: theme.spacing.sm },
  nested: { paddingLeft: theme.spacing.lg },
  flex: { flex: 1, minWidth: 0 },
});
