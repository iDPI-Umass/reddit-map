import prompts from "prompts";
import { Ensemble, parseSecretName } from "ensemble";
import * as h from "./helpers.mjs";

const secretsManager = new Ensemble.SecretsManager();


const generate = async function ({ type, name, bundle }) {
  let result;

  switch ( type ) {
    case "environment":
      result = process.env[ name ];
      if ( result == null ) {
        throw new Error( `Secret [ ${ name } ] environment variable not set` );
      }
      return result;
    case "prompt":
      result = await prompts({
        type: "password",
        name: "value",
        message: `Enter secret [ ${ name } ]:`
      });
      return result.value;
    case "bundle":
      result = {};
      for ( const config of bundle ) {
        result[ config.name ] = await generate( config );
      }
      return JSON.stringify( result );
    default:
      throw new Error( "unknown secret type" );
  }
};


// Verify that all secrets in config exist
const check = async function ( config ) {
  const secrets = config.secrets ?? [];
  const missing = [];
  for ( const secret of secrets ) {
    const exists = await secretsManager.hasSecret( secret.name );
    if ( !exists ) {
      missing.push( secret.name );
    }
  }

  if ( missing.length > 0 ) {
    for ( const name of missing ) {
      console.warn( `Secret [ ${ name } ] does not exist` );
    }
    throw new Error( "secrets: check failed" );
  }
};

const findEntry = function ( _name, secrets ) {
  const [ name, subName ] = parseSecretName( _name );

  if ( subName != null ) {
    const entry = secrets.find( secret => secret.name === name );
    return entry?.bundle?.find( secret => secret.name === subName );
  } else {
    return secrets.find( secret => secret.name === name );
  }
};

// Update a specific secret, creating if it doesn't yet exist.
const put = async function ( config ) {
  const name = h.getFlag( "name", config );
  const secrets = config.secrets ?? [];
  const entry = findEntry( name, secrets );

  if ( entry == null ) {
    throw new Error( `secrets: put secret failed, [ ${ name } ] is not configured.` );
  } else {
    const secret = await generate( entry );
    await secretsManager.setSecret( name, secret );
  }
};

// Cycle through all secrets and update only if they do not yet exist.
const putAll = async function ( config ) {
  const secrets = config.secrets ?? [];
  const missing = [];
  for ( const entry of secrets ) {
    const exists = await secretsManager.hasSecret( entry.name );
    if ( exists === false ) {
      missing.push( entry );
    }
  }

  if ( missing.length > 0 ) {
    for ( const entry of missing ) {
      try {
        const secret = await generate( entry );
        await secretsManager.setSecret( entry.name, secret );
        console.log( `updated secret [ ${ entry.name } ]` );
      } catch ( error ) {
        console.error( error.message );
      }
    }
  }
};

// Fetch and display a given secret from secrets' storage.
const get = async function ( config ) {
  const name = h.getFlag( "name", config );
  console.log( `\n${ await secretsManager.getSecret( name ) }\n` );
};

// Remove a given secret from secrets' storage.
const remove = async function ( config ) {
  const name = h.getFlag( "name", config );
  await secretsManager.deleteSecret( name );
  console.log( `secret: deleted secret [ ${ name } ]` );
};


export {
  check,
  put,
  putAll,
  get,
  remove
};
