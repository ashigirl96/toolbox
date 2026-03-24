import { TaggedError } from "better-result"

const PackageNotFoundError_base = TaggedError("PackageNotFound")<{
	name: string
	registry: string
	message: string
}>()
export class PackageNotFoundError extends PackageNotFoundError_base {}

const VersionNotFoundError_base = TaggedError("VersionNotFound")<{
	name: string
	version: string
	registry: string
	message: string
	availableVersions?: string[]
}>()
export class VersionNotFoundError extends VersionNotFoundError_base {}

const NoRepoUrlError_base = TaggedError("NoRepoUrl")<{
	name: string
	version: string
	registry: string
	message: string
}>()
export class NoRepoUrlError extends NoRepoUrlError_base {}

const RegistryFetchError_base = TaggedError("RegistryFetch")<{
	registry: string
	message: string
	cause: string
}>()
export class RegistryFetchError extends RegistryFetchError_base {}

const CloneError_base = TaggedError("Clone")<{
	repoUrl: string
	message: string
	ref?: string
	cause: string
}>()
export class CloneError extends CloneError_base {}

const RepoNotFoundError_base = TaggedError("RepoNotFound")<{
	host: string
	owner: string
	repo: string
	message: string
}>()
export class RepoNotFoundError extends RepoNotFoundError_base {}

const RateLimitError_base = TaggedError("RateLimit")<{
	host: string
	message: string
}>()
export class RateLimitError extends RateLimitError_base {}

const InvalidInputError_base = TaggedError("InvalidInput")<{
	input: string
	reason: string
	message: string
}>()
export class InvalidInputError extends InvalidInputError_base {}

const SourceNotFoundError_base = TaggedError("SourceNotFound")<{
	name: string
	message: string
}>()
export class SourceNotFoundError extends SourceNotFoundError_base {}

export type LibrarianError =
	| PackageNotFoundError
	| VersionNotFoundError
	| NoRepoUrlError
	| RegistryFetchError
	| CloneError
	| RepoNotFoundError
	| RateLimitError
	| InvalidInputError
	| SourceNotFoundError
