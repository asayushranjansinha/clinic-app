// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { TriangleAlert } from 'lucide-react-native';
import { useCodeUsage } from '@/api/queries';
import { List, Row } from '@/ui/list';

/** From this share of the daily allowance on, the owner should know. */
const WARN_FROM = 0.8;

/** Warns before the clinic runs out of login codes for the day. Renders nothing on a normal day. */
export function CodeUsageNote() {
  const { data } = useCodeUsage();
  if (!data || data.sent < data.limit * WARN_FROM) return null;
  return (
    <List>
      <Row
        icon={TriangleAlert}
        tone="danger"
        title={`${data.sent} of ${data.limit} login codes used in the last day`}
        detail="When they run out, people who need a code cannot sign in for a while."
      />
    </List>
  );
}
