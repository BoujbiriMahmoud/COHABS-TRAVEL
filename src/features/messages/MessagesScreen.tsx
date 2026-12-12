import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AppHeader,
  AppText,
  Avatar,
  Button,
  Card,
  Divider,
  EmptyState,
  ListRow,
  Screen,
  SearchInput,
  theme,
} from '../../design-system';
import { residentHouse, useResident } from '../resident/ResidentContext';

type Message = { sender: string; body: string };

type Conversation = {
  title: string;
  category: 'House' | 'Direct';
  messages: readonly [Message, ...Message[]];
};

const sampleConversations: readonly Conversation[] = [
  {
    title: 'Your house',
    category: 'House',
    messages: [
      { sender: 'Mina Park', body: 'I’ll set the table for house supper on Friday.' },
      { sender: 'Jules Laurent', body: 'I can bring bread and a salad.' },
    ],
  },
  {
    title: 'Mina Park',
    category: 'Direct',
    messages: [{ sender: 'Mina Park', body: 'The house guide is on the shelf in the lounge.' }],
  },
  {
    title: 'Noor Saleh',
    category: 'Direct',
    messages: [{ sender: 'Noor Saleh', body: 'Thanks for showing me around the shared kitchen!' }],
  },
];

const filters = ['All', 'House', 'Direct'] as const;
type Filter = (typeof filters)[number];

export function MessagesScreen() {
  const [filter, setFilter] = useState<Filter>('All');
  const [query, setQuery] = useState('');
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const houseName = residentHouse(useResident().state)?.name;
  const conversations = sampleConversations.map((item) =>
    item.category === 'House' && houseName ? { ...item, title: houseName } : item);

  if (conversation) {
    return (
      <Screen testID="message-thread-screen">
        <AppHeader title={conversation.title} onBack={() => setConversation(null)} backLabel="Back to Messages" />
        <View style={styles.thread}>
          {conversation.messages.map((message) => (
            <Card key={message.body} tone="soft">
              <View style={styles.message}>
                <Avatar label={message.sender} size="sm" />
                <View style={styles.messageText}>
                  <AppText variant="label">{message.sender}</AppText>
                  <AppText>{message.body}</AppText>
                </View>
              </View>
            </Card>
          ))}
        </View>
      </Screen>
    );
  }

  const search = query.trim().toLowerCase();
  const visible = conversations.filter((item) =>
    (filter === 'All' || item.category === filter) &&
    (item.title.toLowerCase().includes(search) || item.messages.some((message) => message.body.toLowerCase().includes(search))),
  );

  return (
    <Screen testID="messages-screen">
      <AppHeader title="Messages" />

      <View style={styles.controls}>
        <SearchInput label="Search conversations" value={query} onChangeText={setQuery} placeholder="Search conversations" />
        <View style={styles.filters}>
          {filters.map((item) => (
            <Button key={item} title={item} selected={filter === item}
              variant={filter === item ? 'primary' : 'secondary'} onPress={() => setFilter(item)} />
          ))}
        </View>
      </View>

      {visible.length > 0 ? (
        <Card>
          {visible.map((item, index) => (
            <View key={item.title}>
              {index > 0 ? <Divider /> : null}
              <ListRow
                title={item.title}
                subtitle={(item.messages[item.messages.length - 1] ?? item.messages[0]).body}
                leading={<Avatar label={item.title} />}
                onPress={() => setConversation(item)}
              />
            </View>
          ))}
        </Card>
      ) : (
        <EmptyState icon="search-outline" title="No conversations found" description="Try a different search or conversation type." />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  controls: { gap: theme.spacing.md },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  thread: { gap: theme.spacing.sm },
  message: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.md },
  messageText: { flex: 1, gap: theme.spacing.xs },
});
