# Cordy function result examples

These are representative successful results from an EVM test setup. Transaction hashes, balances, routes, and amounts will differ for each wallet and call.

## `cordy.balance()`

```json
{
  "success": true,
  "network": "sepolia",
  "balance": "7622.5",
  "asset": "USDC",
  "postQuantum": false
}
```

## `cordy.swap()`

```json
{
  "success": true,
  "network": "evm",
  "from": "USDC",
  "to": "ETH",
  "amountIn": "1000",
  "estimatedAmountOut": "0.021436791889611988",
  "version": "v3",
  "feeTier": 100,
  "transactionHash": "0xdfcffb5bed6ee96685fc81798ac9cb36321cff1bd9697f6a7ab2edc48bdf94f7"
}
```

## `cordy.transfer()`

```json
{
  "success": true,
  "asset": "USDC",
  "network": "evm",
  "transactionHash": "0x54bff4265c0c95e71d7f91f6e37c153136c04d23fd1de3aee73738960a55e37b"
}
```

## `cordy.bridge()`

This result means the source CCTP burn was submitted. The destination mint is still pending.

```json
{
  "success": true,
  "asset": "USDC",
  "from": "internal",
  "to": "external",
  "fromNetwork": "Ethereum Sepolia",
  "toNetwork": "Base Sepolia",
  "routeId": "sepolia-base-sepolia-usdc",
  "routeName": "Ethereum Sepolia ↔ Base Sepolia · USDC",
  "amount": "1000",
  "ownerAddress": "0x03CAB815047EB5952440E389AFc4563A6a20735B",
  "burnTransactionHash": "0x6a44ed0a03abbb51127bb232626b9b5b4a13fa0787370dcfee64955a7765818e",
  "approvalTransactionHash": "0x0b96757a63dc4a785b73d1725ab4fcfb40daae1df9567646b76a072a5c7780e6",
  "transactionHash": "0x6a44ed0a03abbb51127bb232626b9b5b4a13fa0787370dcfee64955a7765818e",
  "status": "pending"
}
```

## `cordy.burn_recovery()`

This result shows a destination transaction submitted for a Stellar Testnet burn being recovered to Ethereum Sepolia.

```json
{
  "success": true,
  "from": "internal",
  "to": "external",
  "routeId": "stellar-testnet-sepolia-usdc",
  "routeName": "Stellar Testnet ↔ Ethereum Sepolia · USDC",
  "amount": "1000.0",
  "asset": "USDC",
  "fromNetwork": "Stellar Testnet",
  "toNetwork": "Ethereum Sepolia",
  "burnTransactionHash": "ee206e3513756103a209e19351b5321117c9cbe6c03f9f48e97ade9305d9e140",
  "transactionHash": "0xfc6b625f5b854d564ad5a0b22d6b69cf7ed6dd7fef06d2fdcc76f46848a24474",
  "status": "submitted",
  "ownerAddress": "GDF6PJYLDT6MC47VF46DCOK6BUXUVI5IT3Z23BNUHH2S7WWTNDN2PBCA"
}
```
