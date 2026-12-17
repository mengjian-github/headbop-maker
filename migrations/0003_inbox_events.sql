ALTER TABLE shipsite_contact_messages ADD COLUMN path TEXT DEFAULT '/contact/';
ALTER TABLE shipsite_contact_messages ADD COLUMN payload TEXT;
UPDATE shipsite_contact_messages SET payload=json_object('name','','email',coalesce(email,''),'message',message) WHERE payload IS NULL;
ALTER TABLE shipsite_events ADD COLUMN props TEXT;
ALTER TABLE shipsite_events ADD COLUMN occurred_at TEXT;
ALTER TABLE shipsite_events ADD COLUMN sid TEXT;
UPDATE shipsite_events SET props=props_json, occurred_at=created_at WHERE occurred_at IS NULL;
CREATE INDEX idx_shipsite_events_occurred ON shipsite_events(occurred_at DESC, id);
