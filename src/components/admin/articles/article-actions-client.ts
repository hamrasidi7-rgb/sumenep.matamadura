// The article Server Actions as the browser calls them. Every call first
// ensures the page URL is under basePath "/sumenep" (ensureBrowserUrlInBasePath),
// because Next.js POSTs a Server Action to the URL of the open page: outside
// "/sumenep" that POST reaches WordPress instead of the CMS (C-01).
//
// Client components import article actions from HERE, never directly from
// "@/app/(admin)/admin/(panel)/artikel/actions" (tests/unit/base-path-routing.test.ts
// checks this).

import {
  changeArticleStateAction as changeArticleStateServer,
  createArticleAction as createArticleServer,
  deleteArticleAction as deleteArticleServer,
  publishArticleAction as publishArticleServer,
  revisionSnapshotAction as revisionSnapshotServer,
  saveArticleAction as saveArticleServer,
  searchLinkTargetsAction as searchLinkTargetsServer,
  updateMediaMetaAction as updateMediaMetaServer,
} from "@/app/(admin)/admin/(panel)/artikel/actions";
import { ensureBrowserUrlInBasePath } from "@/lib/browser-url";

function guarded<Args extends unknown[], Result>(action: (...args: Args) => Promise<Result>): (...args: Args) => Promise<Result> {
  return (...args: Args) => {
    ensureBrowserUrlInBasePath();
    return action(...args);
  };
}

export const createArticleAction = guarded(createArticleServer);
export const saveArticleAction = guarded(saveArticleServer);
export const publishArticleAction = guarded(publishArticleServer);
export const changeArticleStateAction = guarded(changeArticleStateServer);
export const deleteArticleAction = guarded(deleteArticleServer);
export const searchLinkTargetsAction = guarded(searchLinkTargetsServer);
export const updateMediaMetaAction = guarded(updateMediaMetaServer);
export const revisionSnapshotAction = guarded(revisionSnapshotServer);
