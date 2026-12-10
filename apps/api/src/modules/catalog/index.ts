import type { AnyCommand } from '../../pipeline/define-command.ts';
import { createAssetCreate } from './commands/asset-create.ts';
import { assetMarkFound, assetMarkLost, assetRetire } from './commands/asset-lifecycle.ts';
import { assetUpdate } from './commands/asset-update.ts';
import { createLabelGenerate } from './commands/label-generate.ts';
import { modelCreate, modelUpdate } from './commands/model.ts';
import type { CatalogDeps } from './shared.ts';

export type { CatalogDeps } from './shared.ts';

export function createCatalogCommands(deps: CatalogDeps): AnyCommand[] {
  return [modelCreate, modelUpdate, createAssetCreate(deps), assetUpdate, assetRetire, assetMarkLost, assetMarkFound, createLabelGenerate(deps)];
}
