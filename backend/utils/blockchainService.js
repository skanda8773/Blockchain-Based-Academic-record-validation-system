const { Web3 } = require('web3');
const solc = require('solc');
const fs = require('fs');
const path = require('path');

class BlockchainService {
    constructor() {
        this.web3 = null;
        this.contract = null;
        this.account = null;
        this.contractAddress = null;
    }

    async initialize() {
        const candidateUrls = [
            process.env.GANACHE_URL,
            process.env.BLOCKCHAIN_URL,
            'http://127.0.0.1:8545',
            'http://localhost:8545',
            'http://127.0.0.1:7545',
            'http://localhost:7545'
        ].filter(Boolean);

        for (const url of candidateUrls) {
            try {
                const candidateWeb3 = new Web3(url);
                const accounts = await candidateWeb3.eth.getAccounts();
                if (accounts && accounts.length > 0) {
                    this.web3 = candidateWeb3;
                    this.account = accounts[0];
                    this.connectedUrl = url;
                    console.log(`✓ Connected to Ganache blockchain at ${url}`);
                    console.log('✓ Using account:', this.account);
                    return true;
                }
            } catch (err) {
                // Try next URL
            }
        }

        console.error('Failed to connect to blockchain: Could not reach Ganache on ports 8545 or 7545.');
        console.error('Make sure Ganache is running (ganache --port 8545 or Ganache GUI on port 7545).');
        return false;
    }

    async deployContract() {
        try {
            // Read and compile contract
            const contractPath = path.join(__dirname, '../../blockchain/AcademicRecords.sol');
            const source = fs.readFileSync(contractPath, 'utf8');
            const evmVersion = process.env.SOLC_EVM_VERSION || 'paris';

            console.log(`Compiling smart contract with solc ${solc.version()} (evmVersion: ${evmVersion})...`);

            const input = {
                language: 'Solidity',
                sources: {
                    'AcademicRecords.sol': {
                        content: source
                    }
                },
                settings: {
                    evmVersion,
                    outputSelection: {
                        '*': {
                            '*': ['*']
                        }
                    }
                }
            };

            const output = JSON.parse(solc.compile(JSON.stringify(input)));

            if (output.errors && output.errors.length > 0) {
                const errors = output.errors.filter((item) => item.severity === 'error');
                const warnings = output.errors.filter((item) => item.severity !== 'error');

                warnings.forEach((warning) => {
                    console.warn('Solidity warning:', warning.formattedMessage || warning.message);
                });

                if (errors.length > 0) {
                    throw new Error(
                        `Solidity compilation failed:\n${errors
                            .map((err) => err.formattedMessage || err.message)
                            .join('\n')}`
                    );
                }
            }

            const contract = output.contracts['AcademicRecords.sol']['AcademicRecords'];

            if (!contract?.evm?.bytecode?.object) {
                throw new Error('Compiled contract bytecode is empty. Check Solidity compiler output.');
            }

            // Deploy contract
            const AcademicRecords = new this.web3.eth.Contract(contract.abi);

            const deployment = await AcademicRecords.deploy({
                data: '0x' + contract.evm.bytecode.object
            }).send({
                from: this.account,
                gas: 3000000
            });

            this.contractAddress = deployment.options.address;
            this.contract = deployment;

            console.log('✓ Contract deployed at:', this.contractAddress);

            // Save contract address and ABI
            const config = {
                address: this.contractAddress,
                abi: contract.abi
            };

            fs.writeFileSync(
                path.join(__dirname, 'contract-config.json'),
                JSON.stringify(config, null, 2)
            );

            return this.contractAddress;
        } catch (error) {
            console.error('Contract deployment failed:', error);
            throw error;
        }
    }

    async loadContract() {
        try {
            if (!this.web3) {
                const connected = await this.initialize();
                if (!connected) {
                    throw new Error('Blockchain connection is unavailable');
                }
            }

            const configPath = path.join(__dirname, 'contract-config.json');

            if (!fs.existsSync(configPath)) {
                throw new Error('Contract not deployed. Run deployContract() first.');
            }

            const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
            this.contractAddress = config.address;
            this.contract = new this.web3.eth.Contract(config.abi, config.address);

            console.log('✓ Contract loaded from:', this.contractAddress);
            return true;
        } catch (error) {
            console.error('Failed to load contract:', error);
            return false;
        }
    }

    async addRecord(recordData) {
        try {
            if (!this.web3) {
                const connected = await this.initialize();
                if (!connected) {
                    throw new Error('Blockchain connection is unavailable');
                }
            }
            if (!this.contract) {
                await this.loadContract();
            }

            const { recordId, studentId, organizationId, branchId, fileHash, approvedBy } = recordData;

            const receipt = await this.contract.methods.addRecord(
                recordId,
                studentId,
                organizationId,
                branchId,
                fileHash,
                approvedBy
            ).send({
                from: this.account,
                gas: 500000
            });

            return {
                transactionHash: receipt.transactionHash,
                blockNumber: receipt.blockNumber,
                gasUsed: receipt.gasUsed,
                status: receipt.status
            };
        } catch (error) {
            console.error('Failed to add record to blockchain:', error);
            throw error;
        }
    }

    async getRecord(recordId) {
        try {
            if (!this.contract) {
                await this.loadContract();
            }

            const record = await this.contract.methods.getRecord(recordId).call();

            return {
                recordId: record[0],
                studentId: record[1],
                organizationId: record[2],
                branchId: record[3],
                fileHash: record[4],
                approvedBy: record[5],
                timestamp: Number(record[6]),
                revoked: Boolean(record[7]),
                revocationReason: record[8],
                revokedAt: Number(record[9])
            };
        } catch (error) {
            console.error('Failed to get record from blockchain:', error);
            return null;
        }

    }

    async revokeRecord(recordId, reason) {
        if (!this.web3) {
            const connected = await this.initialize();
            if (!connected) {
                throw new Error('Blockchain connection is unavailable');
            }
        }
        if (!this.contract) {
            await this.loadContract();
        }

        const receipt = await this.contract.methods.revokeRecord(recordId, reason).send({
            from: this.account,
            gas: 200000
        });

        return {
            transactionHash: receipt.transactionHash,
            blockNumber: receipt.blockNumber,
            gasUsed: receipt.gasUsed,
            status: receipt.status
        };
    }

    async recordExists(recordId) {
        try {
            if (!this.contract) {
                await this.loadContract();
            }

            return await this.contract.methods.recordExists(recordId).call();
        } catch (error) {
            console.error('Failed to check record existence:', error);
            return false;
        }
    }

    async getTotalRecords() {
        try {
            if (!this.contract) {
                await this.loadContract();
            }

            const total = await this.contract.methods.getTotalRecords().call();
            return Number(total);
        } catch (error) {
            console.error('Failed to get total records:', error);
            return 0;
        }
    }
}

module.exports = new BlockchainService();
