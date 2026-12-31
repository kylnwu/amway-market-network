/// <reference path="../pb_data/types.d.ts" />
// Rename the member display field from `name` to `nickname`.
// The product only asks for a nickname; no real name is required or shown.
migrate((app) => {
  const collection = app.findCollectionByNameOrId('members');
  const hasName = Boolean(collection.fields.getByName('name'));
  const hasNickname = Boolean(collection.fields.getByName('nickname'));
  if (!hasName || hasNickname) return;

  collection.fields.add(new TextField({ name: 'nickname', required: false, max: 40 }));
  app.save(collection);

  const records = app.findAllRecords('members');
  records.forEach((record) => {
    record.set('nickname', record.getString('name'));
    app.save(record);
  });

  const updated = app.findCollectionByNameOrId('members');
  const nickname = updated.fields.getByName('nickname');
  if (nickname) nickname.required = true;
  updated.fields.removeByName('name');
  app.save(updated);
}, (app) => {
  const collection = app.findCollectionByNameOrId('members');
  const hasNickname = Boolean(collection.fields.getByName('nickname'));
  const hasName = Boolean(collection.fields.getByName('name'));
  if (!hasNickname || hasName) return;

  collection.fields.add(new TextField({ name: 'name', required: false, max: 40 }));
  app.save(collection);

  const records = app.findAllRecords('members');
  records.forEach((record) => {
    record.set('name', record.getString('nickname'));
    app.save(record);
  });

  const updated = app.findCollectionByNameOrId('members');
  const name = updated.fields.getByName('name');
  if (name) name.required = true;
  updated.fields.removeByName('nickname');
  app.save(updated);
});
