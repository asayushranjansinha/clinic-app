-- Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

-- Why money was given back.
ALTER TABLE payments ADD COLUMN note text;
ALTER TABLE payments ADD CONSTRAINT payments_refund_reason CHECK (kind = 'payment' OR note IS NOT NULL);

-- Refunds only ever return an advance, so money on a bill never has a refund against it.
ALTER TABLE payments ADD CONSTRAINT payments_refund_from_advance CHECK (kind = 'payment' OR invoice_id IS NULL);

CREATE INDEX payments_by_receipt ON payments (receipt_id);
CREATE INDEX payments_refunds ON payments (refund_of) WHERE refund_of IS NOT NULL;
