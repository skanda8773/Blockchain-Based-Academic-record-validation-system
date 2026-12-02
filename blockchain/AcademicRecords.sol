// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.0;

contract AcademicRecords {
    struct Record {
        string recordId;
        string studentId;
        string organizationId;
        string branchId;
        string fileHash;
        string[] approvedBy;
        uint256 timestamp;
        bool revoked;
        string revocationReason;
        uint256 revokedAt;
        bool exists;
    }
    
    mapping(string => Record) private records;
    string[] private recordIds;
    
    event RecordAdded(
        string indexed recordId,
        string studentId,
        string fileHash,
        uint256 timestamp
    );

    event RecordRevoked(
        string indexed recordId,
        string reason,
        uint256 timestamp
    );
    
    function addRecord(
        string memory _recordId,
        string memory _studentId,
        string memory _organizationId,
        string memory _branchId,
        string memory _fileHash,
        string[] memory _approvedBy
    ) public {
        require(!records[_recordId].exists, "Record already exists");
        
        records[_recordId] = Record({
            recordId: _recordId,
            studentId: _studentId,
            organizationId: _organizationId,
            branchId: _branchId,
            fileHash: _fileHash,
            approvedBy: _approvedBy,
            timestamp: block.timestamp,
            revoked: false,
            revocationReason: "",
            revokedAt: 0,
            exists: true
        });
        
        recordIds.push(_recordId);
        
        emit RecordAdded(_recordId, _studentId, _fileHash, block.timestamp);
    }
    
    function getRecord(string memory _recordId) public view returns (
        string memory recordId,
        string memory studentId,
        string memory organizationId,
        string memory branchId,
        string memory fileHash,
        string[] memory approvedBy,
        uint256 timestamp,
        bool revoked,
        string memory revocationReason,
        uint256 revokedAt
    ) {
        require(records[_recordId].exists, "Record does not exist");
        Record memory record = records[_recordId];
        return (
            record.recordId,
            record.studentId,
            record.organizationId,
            record.branchId,
            record.fileHash,
            record.approvedBy,
            record.timestamp,
            record.revoked,
            record.revocationReason,
            record.revokedAt
        );
    }

    function revokeRecord(string memory _recordId, string memory _reason) public {
        require(records[_recordId].exists, "Record does not exist");
        require(!records[_recordId].revoked, "Record already revoked");

        records[_recordId].revoked = true;
        records[_recordId].revocationReason = _reason;
        records[_recordId].revokedAt = block.timestamp;

        emit RecordRevoked(_recordId, _reason, block.timestamp);
    }

    function isRevoked(string memory _recordId) public view returns (bool) {
        require(records[_recordId].exists, "Record does not exist");
        return records[_recordId].revoked;
    }
    
    function recordExists(string memory _recordId) public view returns (bool) {
        return records[_recordId].exists;
    }
    
    function getTotalRecords() public view returns (uint256) {
        return recordIds.length;
    }
}
